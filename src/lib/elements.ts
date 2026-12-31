import { DEFAULT_ELEMENT_COLOR, MaterialSwatchId } from './colors';
import { DIVISIONS_EXTRA_OFFERED } from './parityNeeds';
import {
  ElevationModel,
  FLOOR_CLEAR_INCHES,
  findFloorAtY,
} from './elevation';

export type ElementKind =
  | 'window'
  | 'door'
  | 'balcony'
  | 'toilet-vent'
  | 'rolling-shutter'
  | 'open-parking-bay'
  | 'balcony-back-window-wall'
  | 'horizontal-band'
  | 'cornice'
  | 'vertical-fin'
  | 'slim-strip'
  | 'parallel-strips'
  | 'horizontal-groove'
  | 'thin-lines'
  | 'decorative-rafters'
  | 'pergola'
  | 'wall-light'
  | 'up-down-light'
  | 'concealed-light'
  | 'balcony-ceiling-light'
  | 'main-gate'
  | 'wicket-gate'
  | 'compound-wall'
  | 'gate-pillar'
  | 'plinth-steps'
  | 'square-column'
  | 'round-column'
  | 'arch'
  | 'cladding-panel'
  | 'slotted-accent-strip'
  | 'jaali-screen'
  | 'nameplate-plaque'
  | 'planter-box'
  | 'decorative-panel'
  | 'drop-wall'
  | 'leaf-jaali-screen'
  | 'gate-transom-grille'
  | 'exhaust-fan'
  | 'staircase-mumty'
  | 'overhead-water-tank'
  | 'box-bay-window'
  | 'corner-l-window'
  | 'staircase-glazing'
  | 'louvered-ventilator'
  | 'royal-teak-door'
  | 'double-foyer-entrance'
  | 'balcony-glass-slider'
  | 'ms-vertical-railing'
  | 'ms-horizontal-railing'
  | 'cnc-jaali-rail'
  | 'roof-pergola-canopy'
  | 'staircase-mumty-room'
  | 'overhead-water-tank-stand'
  | 'ms-wood-sliding-gate'
  | 'royal-double-swing-gate'
  | 'pedestrian-wicket-gate'
  | 'compound-wall-panel'
  | 'gate-pillar-led-lamp'
  | 'wall-base-mass'
  | 'c-channel-box-band'
  | 'cantilever-slab-leds'
  | 'vertical-ms-louver-fins'
  | 'hpl-wood-plank-wall'
  | 'travertine-stone-panel'
  | 'exposed-brick-panel'
  | 'triple-casement-window'
  | 'four-track-sliding-window'
  | 'arched-window'
  | 'round-window'
  | 'slit-window'
  | 'french-window'
  | 'stone-frame-window'
  | 'grille-window'
  | 'glass-panel-door'
  | 'french-door'
  | 'door-with-sidelights'
  | 'door-with-steps'
  | 'sectional-garage-door'
  | 'bi-fold-gate'
  | 'sliding-gate'
  | 'double-swing-gate'
  | 'cantilever-balcony'
  | 'juliet-balcony'
  | 'planter-edge-balcony'
  | 'corner-balcony'
  | 'pergola-top-balcony'
  | 'ss-pipe-railing'
  | 'frameless-glass-railing'
  | 'stone-baluster-railing'
  | 'wooden-slat-railing'
  | 'random-rubble-stone-panel'
  | 'wpc-wood-panel'
  | 'acp-panel'
  | 'cement-texture-panel'
  | 'vertical-groove-panel'
  | 'horizontal-slat-panel'
  | 'tile-cladding-panel'
  | 'terracotta-panel'
  | 'metal-mesh-panel'
  | 'sloped-tile-roof'
  | 'lift-headroom'
  | 'ac-outdoor-unit'
  | 'cctv-camera'
  | 'letter-box'
  | 'rainwater-pipe'
  | 'sunshade-chajja'
  | 'ventilator-block'
  | 'skylight'
  | 'solar-panel'
  | 'awning-window'
  | 'fixed-picture-window'
  | 'casement-transom-window'
  | 'ribbon-strip-window'
  | 'projected-stone-sill-window'
  | 'dutch-door'
  | 'flush-grooved-door'
  | 'steel-security-door'
  | 'louvered-door'
  | 'arched-top-door'
  | 'laser-cut-jaali-gate'
  | 'wooden-plank-gate'
  | 'corrugated-sheet-gate'
  | 'telescopic-sliding-gate'
  | 'arched-top-gate'
  | 'curved-balcony'
  | 'privacy-screen-balcony'
  | 'double-height-balcony'
  | 'bay-balcony'
  | 'ac-ledge-balcony'
  | 'ms-square-tube-railing'
  | 'wire-rope-railing'
  | 'perforated-sheet-railing'
  | 'diagonal-cross-railing'
  | 'glass-handrail-railing'
  | 'fluted-stone-panel'
  | 'stacked-stone-panel'
  | 'brick-jaali-panel'
  | 'marble-panel'
  | 'granite-panel'
  | 'gable-roof-section'
  | 'hip-roof-section'
  | 'roof-terrace-planter'
  | 'solar-water-heater'
  | 'roof-access-hatch'
  | 'beam-projection'
  | 'pilaster'
  | 'column-capital'
  | 'plinth-band'
  | 'corner-pillar-groove'
  | 'hopper-window'
  | 'tilt-and-turn-window'
  | 'oriel-window'
  | 'clerestory-window'
  | 'square-bay-window'
  | 'pivot-door'
  | 'bi-fold-door'
  | 'pocket-sliding-door'
  | 'six-panel-door'
  | 'vision-slit-door'
  | 'picket-gate'
  | 'mesh-gate'
  | 'cantilever-gate'
  | 'garden-gate'
  | 'recessed-balcony'
  | 'jaali-front-balcony'
  | 'terrace-balcony'
  | 'pergola-planter-balcony'
  | 'cast-iron-ornate-railing'
  | 'wood-ms-hybrid-railing'
  | 'glass-posts-railing'
  | 'ms-flat-bar-railing'
  | 'chain-link-railing'
  | 'sandstone-panel'
  | 'kota-stone-panel'
  | 'laminate-panel'
  | 'concrete-board-panel'
  | 'shingle-panel'
  | 'chimney'
  | 'roof-vent'
  | 'terrace-shade-sail'
  | 'guard-room'
  | 'car-porch'
  | 'parking-shed'
  | 'ac-grill-enclosure'
  | 'electrical-meter-box'
  | 'cantilever-slab-projection'
  | 'drop-beam'
  | 'architrave-band'
  | 'stone-quoin-corner'
  | 'continuous-lintel-band'
  | 'bicycle-stand'
  | 'outdoor-bench'
  | 'dustbin-enclosure'
  | 'clothes-drying-stand'
  | 'storage-box-balcony'
  | 'swing-balcony'
  | 'bar-counter-balcony'
  | 'french-door-balcony'
  | 'corner-window-wrap'
  | 'skylight-window'
  | 'louvered-top-window'
  | 'carved-teak-door'
  | 'glass-pivot-door'
  | 'arched-double-door'
  | 'ms-designer-gate'
  | 'wood-steel-combo-gate'
  | 'hanging-planter-balcony'
  | 'glass-corner-balcony'
  | 'bamboo-railing'
  | 'terracotta-jaali-railing'
  | 'sandstone-jaali-panel'
  | 'diamond-jaali-panel'
  | 'wood-plank-cladding'
  | 'roof-garden-bed'
  | 'terrace-pergola-roof'
  | 'corner-column-cladding'
  | 'stepped-parapet-band'
  | 'house-number-plaque'
  | 'wall-mounted-planter'
  | 'sloped-canopy-roof'
  | 'corner-wrap-balcony'
  | 'stone-pillar-band'
  | 'hanging-planter'
  | 'planter-bed'
  | 'tropical-plant'
  | 'lawn-strip'
  | 'road-curb'
  | 'landscape-tree'
  | 'bollard-light'
  | 'entrance-steps'
  | 'external-staircase'
  | 'corbel'
  | 'corbel-row'
  | 'dentil-cornice'
  | 'cove-cornice'
  | 'wood-slat-slit-screen'
  | 'recessed-balcony-wood-soffit'
  | 'stone-gate-pillar-planter'
  | 'charcoal-grid-panel'
  | 'frame-box-balcony'
  | 'entrance-wood-sconce-panel'
  | 'terrace-glass-planter-railing'
  | 'vertical-bar-compound-gate'
  | 'curtain-interior'
  | 'deep-reveal-window'
  | 'neem-tree'
  | 'palm-tree'
  | 'bougainvillea'
  | 'cantilever-soffit-slab'
  | 'side-return-wall'
  | 'perforated-metal-screen'
  | 'rounded-frame-balcony'
  | 'arched-soffit-balcony'
  | 'timber-louver-shutters'
  | 'geometric-laser-screen'
  | 'car-silhouette'
  | 'scale-figure'
  | 'shrub-plant'
  | 'jharokha-balcony'
  | 'deep-verandah-colonnade'
  | 'eggcrate-brise-soleil'
  | 'angled-fin-array'
  | 'void-cube-frame'
  | 'offset-stacked-box'
  | 'glass-penthouse-box'
  | 'chhatri-pavilion'
  | 'barrel-vault-roof'
  | 'dormer-window'
  | 'octagonal-turret'
  | 'double-skin-brick-screen'
  | 'mashrabiya-screen-box'
  | 'pooja-niche'
  | 'tulsi-vrindavan'
  | 'otta-sitout-platform'
  | 'torana-gateway-arch'
  | 'paving-apron'
  | 'rangoli-threshold'
  | 'overhanging-branch-frame'
  | 'neighbour-silhouettes'
  | 'dappled-tree-shadow'
  | 'scooter-silhouette'
  | 'open-casement-shutter'
  | 'safety-grill-box'
  | 'retractable-fabric-awning'
  | 'shopfront-signboard'
  | 'utility-louver-tower'
  | 'glass-lift-tower'
  | 'window-seat-box'
  | 'staircase-interior-glazing'
  | 'timber-oculus-slat-screen'
  | 'angled-bifold-shutters'
  | 'curved-rcc-c-frame'
  | 'interlocking-l-frame-band'
  | 'arched-portal-compound-gate'
  | 'cascading-balcony-planter'
  | 'pill-arch-stone-window'
  | 'perspective-driveway-apron'
  | 'architectural-sheet-frame'
  | 'tpl-balcony-glass-rail'
  | 'tpl-balcony-ms-rail'
  | 'tpl-balcony-recessed-niche'
  | 'tpl-balcony-planter'
  | 'tpl-balcony-pergola'
  | 'tpl-balcony-curved'
  | 'tpl-balcony-double-height'
  | 'tpl-balcony-jaali-privacy'
  | 'tpl-balcony-frame-box'
  | 'tpl-balcony-terrace-swing'
  | 'x-beam-wall-washer'
  | 'voronoi-cnc-jali'
  | 'circle-cutout-pilaster'
  | 'slotted-ladder-pier'
  | 'niche-bar-parapet'
  | 't-post-glass-rail'
  | 'scalloped-twin-arch-fascia'
  | 'checkered-ramp-steps'
  | 'tpl-balcony-navy-groove'
  | 'tpl-balcony-ochre-voronoi'
  | 'tpl-balcony-twin-arch'
  | 'tpl-balcony-niche-bar'
  | 'tpl-balcony-t-post-glass'
  | 'tpl-balcony-slotted-pier';

export type WindowStyle =
  | 'standard'
  | 'sliding-2'
  | 'sliding-3'
  | 'french-casement'
  | 'arch'
  | 'circular'
  | 'safety-grill'
  | 'tall-stair';

export type DoorStyle =
  | 'standard'
  | 'double'
  | 'pivot'
  | 'arched'
  | 'glass-slider';

export type ElementStyle = WindowStyle | DoorStyle;

export type WindowBorderStyle =
  | 'minimal'
  | 'thick'
  | 'projecting'
  | 'contrasting';

export const DEFAULT_WINDOW_BORDER_STYLE: WindowBorderStyle = 'minimal';

export const WINDOW_BORDER_STYLES: readonly {
  id: WindowBorderStyle;
  name: string;
}[] = [
  { id: 'minimal', name: 'Minimal' },
  { id: 'thick', name: 'Thick' },
  { id: 'projecting', name: 'Projecting' },
  { id: 'contrasting', name: 'Contrasting' },
] as const;

export function isValidWindowBorderStyle(
  value: unknown
): value is WindowBorderStyle {
  return (
    typeof value === 'string' &&
    WINDOW_BORDER_STYLES.some((s) => s.id === value)
  );
}

export type BalconyRailingStyle =
  | 'glass'
  | 'ms-steel'
  | 'ss'
  | 'parapet-wall';

export type BalconyFrameStyle =
  | 'thick'
  | 'thin'
  | 'double-layer'
  | 'recessed';

export const DEFAULT_BALCONY_RAILING_STYLE: BalconyRailingStyle = 'glass';
export const DEFAULT_BALCONY_FRAME_STYLE: BalconyFrameStyle = 'thick';

export const BALCONY_RAILING_STYLES: readonly {
  id: BalconyRailingStyle;
  name: string;
}[] = [
  { id: 'glass', name: 'Glass' },
  { id: 'ms-steel', name: 'MS steel' },
  { id: 'ss', name: 'SS' },
  { id: 'parapet-wall', name: 'Parapet wall' },
] as const;

export const BALCONY_FRAME_STYLES: readonly {
  id: BalconyFrameStyle;
  name: string;
}[] = [
  { id: 'thick', name: 'Thick' },
  { id: 'thin', name: 'Thin' },
  { id: 'double-layer', name: 'Double-layer' },
  { id: 'recessed', name: 'Recessed' },
] as const;

export function isValidBalconyRailingStyle(
  value: unknown
): value is BalconyRailingStyle {
  return (
    typeof value === 'string' &&
    BALCONY_RAILING_STYLES.some((s) => s.id === value)
  );
}

export function isValidBalconyFrameStyle(
  value: unknown
): value is BalconyFrameStyle {
  return (
    typeof value === 'string' &&
    BALCONY_FRAME_STYLES.some((s) => s.id === value)
  );
}

export function getBalconyRailingStyleName(
  style?: BalconyRailingStyle
): string {
  return (
    BALCONY_RAILING_STYLES.find((s) => s.id === style)?.name ??
    BALCONY_RAILING_STYLES[0].name
  );
}

/** Stage 5: curtains + interior behind glass (curtain-interior overlay and
 *  the glazed face of deep-reveal-window). Own implementation, no assets. */
export type CurtainStyle =
  | 'sheer-drapes'
  | 'sheer'
  | 'drapes'
  | 'open-drapes'
  | 'blinds';

export const DEFAULT_CURTAIN_STYLE: CurtainStyle = 'sheer-drapes';

export const CURTAIN_STYLES: readonly { id: CurtainStyle; name: string }[] = [
  { id: 'sheer-drapes', name: 'Sheer + side drapes' },
  { id: 'sheer', name: 'Sheer only' },
  { id: 'drapes', name: 'Drapes closed' },
  { id: 'open-drapes', name: 'Drapes open (interior)' },
  { id: 'blinds', name: 'Venetian blinds' },
] as const;

export function isValidCurtainStyle(value: unknown): value is CurtainStyle {
  return (
    typeof value === 'string' && CURTAIN_STYLES.some((s) => s.id === value)
  );
}

export function supportsCurtainKind(kind: ElementKind): boolean {
  // Stage 10 fenestra: every glazed window/door can pick its interior
  // treatment (sheer / drapes / blinds) in the inspector.
  return (
    kind === 'curtain-interior' ||
    kind === 'deep-reveal-window' ||
    ELEMENT_CATEGORY_BY_KIND[kind] === 'windows' ||
    kind === 'balcony-glass-slider' ||
    kind === 'french-door'
  );
}

/** Stage 5: deep window reveal — glass set back from the wall face. */
export const MIN_REVEAL_DEPTH_INCHES = 4;
export const MAX_REVEAL_DEPTH_INCHES = 14;
export const DEFAULT_REVEAL_DEPTH_INCHES = 9;

export function clampRevealDepthInches(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_REVEAL_DEPTH_INCHES;
  return Math.min(
    MAX_REVEAL_DEPTH_INCHES,
    Math.max(MIN_REVEAL_DEPTH_INCHES, Math.round(value))
  );
}

export function supportsRevealKind(kind: ElementKind): boolean {
  return kind === 'deep-reveal-window';
}

/** Recess box (v17.6): front plane -> side returns -> dark back wall.
 *  Depth inches, 0 = flat on wall, 72 = deep loggia. Same field drives
 *  2D recess frame, 3D recess box and BOQ recess line. */
export const MIN_RECESS_DEPTH_INCHES = 0;
export const MAX_RECESS_DEPTH_INCHES = 72;
export function clampRecessDepthInches(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(MAX_RECESS_DEPTH_INCHES, Math.max(MIN_RECESS_DEPTH_INCHES, Math.round(value)));
}
export function supportsRecessKind(kind: ElementKind): boolean {
  // v17.91: word-boundary match — the old /door/ regex offered recess for
  // ac-outdoor-unit and outdoor-bench ("outDOOR"), and /entrance/ for
  // entrance-steps / entrance-wood-sconce-panel, none of which recess.
  // Rolling/sectional shutters DO respond in 3D, so they are offered now.
  const k = String(kind);
  if (k === 'rolling-shutter' || k === 'sectional-garage-door') return true;
  const cat = ELEMENT_CATEGORY_BY_KIND[kind];
  if (cat === 'balconies' || cat === 'balcony-templates' || cat === 'windows') return true;
  if (cat !== 'doors') return false;
  return !/gate/.test(k);
}

/** Balconies whose back opening is cut into the wall in 3D (v17.91: was
 *  7/42). Juliet (railing only) and AC-ledge sit on a solid wall — the
 *  back slider is a separate element there — so they stay uncut. */
export function isBalconyWallCutKind(kind: ElementKind): boolean {
  const cat = ELEMENT_CATEGORY_BY_KIND[kind];
  if (cat !== 'balconies' && cat !== 'balcony-templates') return false;
  return kind !== 'juliet-balcony' && kind !== 'ac-ledge-balcony';
}
export function getDefaultRecessDepthInches(kind: ElementKind): number {
  const cat = ELEMENT_CATEGORY_BY_KIND[kind];
  if (cat === 'balconies' || cat === 'balcony-templates') return 48;
  if (kind === 'balcony-glass-slider') return 36;
  if (cat === 'windows') return 12;
  if (/door|entrance|foyer/.test(String(kind))) return 24;
  return 0;
}

export interface StyleDefinition<T extends ElementStyle = ElementStyle> {
  id: T;
  name: string;
  sizeSummary: string;
  defaultWidthInches: number;
  defaultHeightInches: number;
}

export const WINDOW_STYLES: readonly StyleDefinition<WindowStyle>[] = [
  {
    id: 'standard',
    name: 'Standard',
    sizeSummary: `4'-0" × 4'-0"`,
    defaultWidthInches: 48,
    defaultHeightInches: 48,
  },
  {
    id: 'sliding-2',
    name: 'Sliding 2-track',
    sizeSummary: `5'-0" × 4'-6"`,
    defaultWidthInches: 60,
    defaultHeightInches: 54,
  },
  {
    id: 'sliding-3',
    name: 'Sliding 3-track',
    sizeSummary: `7'-0" × 5'-0"`,
    defaultWidthInches: 84,
    defaultHeightInches: 60,
  },
  {
    id: 'french-casement',
    name: 'French casement',
    sizeSummary: `6'-0" × 6'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 72,
  },
  {
    id: 'arch',
    name: 'Arch',
    sizeSummary: `5'-0" × 6'-0"`,
    defaultWidthInches: 60,
    defaultHeightInches: 72,
  },
  {
    id: 'circular',
    name: 'Circular',
    sizeSummary: `4'-0" dia`,
    defaultWidthInches: 48,
    defaultHeightInches: 48,
  },
  {
    id: 'safety-grill',
    name: 'With safety grill',
    sizeSummary: `5'-0" × 4'-6"`,
    defaultWidthInches: 60,
    defaultHeightInches: 54,
  },
  {
    id: 'tall-stair',
    name: 'Tall stair glazing',
    sizeSummary: `4'-6" × 9'-0"`,
    defaultWidthInches: 54,
    defaultHeightInches: 108,
  },
] as const;

export const DOOR_STYLES: readonly StyleDefinition<DoorStyle>[] = [
  {
    id: 'standard',
    name: 'Standard',
    sizeSummary: `3'-0" × 7'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 84,
  },
  {
    id: 'double',
    name: 'Double',
    sizeSummary: `6'-0" × 8'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 96,
  },
  {
    id: 'pivot',
    name: 'Pivot',
    sizeSummary: `5'-0" × 8'-6"`,
    defaultWidthInches: 60,
    defaultHeightInches: 102,
  },
  {
    id: 'arched',
    name: 'Arched',
    sizeSummary: `5'-0" × 8'-0"`,
    defaultWidthInches: 60,
    defaultHeightInches: 96,
  },
  {
    id: 'glass-slider',
    name: 'Glass slider',
    sizeSummary: `8'-0" × 7'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 90,
  },
] as const;

export function getStylesForKind(
  kind: ElementKind
): readonly StyleDefinition[] | null {
  if (kind === 'window') return WINDOW_STYLES;
  if (kind === 'door') return DOOR_STYLES;
  return null;
}

export function getDefaultStyleForKind(
  kind: ElementKind
): ElementStyle | undefined {
  if (kind === 'window' || kind === 'door') return 'standard';
  return undefined;
}

export function isValidStyleForKind(
  kind: ElementKind,
  style: unknown
): style is ElementStyle {
  if (typeof style !== 'string') return false;
  const list = getStylesForKind(kind);
  if (!list) return false;
  return list.some((s) => s.id === style);
}

export function getStyleDefinition(
  kind: ElementKind,
  style?: ElementStyle
): StyleDefinition | null {
  const list = getStylesForKind(kind);
  if (!list) return null;
  return list.find((s) => s.id === style) ?? list[0];
}

export const MIN_DEPTH_SHADOW = 0;
export const MAX_DEPTH_SHADOW = 100;
export const DEFAULT_DEPTH_SHADOW = 0;

export function clampDepthShadow(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_DEPTH_SHADOW;
  return Math.min(MAX_DEPTH_SHADOW, Math.max(MIN_DEPTH_SHADOW, Math.round(value)));
}

/**
 * Smart per-category architectural 2.5D depth default (0–100) so every placed
 * element automatically exhibits realistic 3D projection, recessed jamb depth,
 * or subtle foreground shadow in the 2D elevation view unless overridden by
 * an explicit `depthShadow` slider value.
 */
export function getDefaultDepthForKind(kind: ElementKind): number {
  const k = String(kind);
  // Deep cantilevered volumes & overhanging roof/slab projections
  if (
    /frame-box|cantilever|chajja|canopy|pergola|mumty|bay-balcony|corner-balcony|corner-wrap|double-height-balcony|awning|shade|cornice|corbel/.test(
      k
    )
  ) {
    return 62;
  }
  // Stage 5: curtains sit behind glass (soft depth); deep-reveal reads deeper
  if (kind === 'curtain-interior') return 40;
  if (kind === 'deep-reveal-window') return 72;
  if (kind === 'ac-outdoor-unit') return 58;
  // Recessed openings (rendered inward with 3D perspective jambs & lintel soffit)
  if (
    /window|glass-slider|glazing|door|arch|car-porch|garage|recessed|niche|skylight|ventilator/.test(
      k
    ) &&
    !/railing|gate/.test(k)
  ) {
    return 48;
  }
  // Medium architectural projections (stone veneer towers, ACP frames, planters, columns, steps)
  if (
    /balcony|stone|travertine|cladding|panel|wood-plank|sconce-panel|planter|column|pillar|pilaster|steps|plinth|band|beam|lintel|parapet|wall/.test(
      k
    ) &&
    !/railing|gate|jaali|louver|screen/.test(k)
  ) {
    return 36;
  }
  // Open metalwork / louvers / plants: subtle cast shadow only (holes remain 100% see-through)
  return 22;
}


export const MIN_DIVISIONS = 1;
export const MAX_DIVISIONS = 6;

export function clampDivisions(value: number): number {
  if (!Number.isFinite(value)) return MIN_DIVISIONS;
  return Math.min(MAX_DIVISIONS, Math.max(MIN_DIVISIONS, Math.round(value)));
}

export function supportsDivisionsKind(kind: ElementKind): boolean {
  // v17.91: kinds measured responding to divisions in 2D or 3D (78 in 3D,
  // 5 in 2D) are offered the control; the parity overlay serves the view
  // that had no bespoke response.
  if (DIVISIONS_EXTRA_OFFERED.has(String(kind))) return true;
  return (
    kind === 'window' ||
    kind === 'door' ||
    kind === 'box-bay-window' ||
    kind === 'corner-l-window' ||
    kind === 'staircase-glazing' ||
    kind === 'royal-teak-door' ||
    kind === 'double-foyer-entrance' ||
    kind === 'balcony-glass-slider' ||
    kind === 'triple-casement-window' ||
    kind === 'four-track-sliding-window' ||
    kind === 'arched-window' ||
    kind === 'slit-window' ||
    kind === 'french-window' ||
    kind === 'stone-frame-window' ||
    kind === 'grille-window' ||
    kind === 'glass-panel-door' ||
    kind === 'french-door' ||
    kind === 'door-with-sidelights' ||
    kind === 'door-with-steps' ||
    kind === 'casement-transom-window' ||
    kind === 'ribbon-strip-window' ||
    kind === 'projected-stone-sill-window' ||
    kind === 'oriel-window' ||
    kind === 'clerestory-window' ||
    kind === 'square-bay-window' ||
    kind === 'bi-fold-door' ||
    kind === 'deep-reveal-window' ||
    String(kind).startsWith('tpl-balcony-')
  );
}

export function getDefaultDivisions(
  kind: ElementKind,
  style?: ElementStyle
): number | undefined {
  if (kind === 'window') {
    const winStyle = (style as WindowStyle | undefined) ?? 'standard';
    if (winStyle === 'sliding-3') return 3;
    return 2;
  }
  if (kind === 'door') {
    const doorStyle = (style as DoorStyle | undefined) ?? 'standard';
    if (doorStyle === 'double' || doorStyle === 'glass-slider') return 2;
    return 1;
  }
  if (kind === 'box-bay-window') return 3;
  if (kind === 'corner-l-window') return 2;
  if (kind === 'staircase-glazing') return 2;
  if (kind === 'royal-teak-door') return 1;
  if (kind === 'double-foyer-entrance') return 2;
  if (kind === 'balcony-glass-slider') return 3;
  if (kind === 'triple-casement-window') return 3;
  if (kind === 'four-track-sliding-window') return 4;
  if (kind === 'arched-window') return 2;
  if (kind === 'slit-window') return 1;
  if (kind === 'french-window') return 2;
  if (kind === 'stone-frame-window') return 2;
  if (kind === 'grille-window') return 2;
  if (kind === 'glass-panel-door') return 1;
  if (kind === 'french-door') return 2;
  if (kind === 'door-with-sidelights') return 1;
  if (kind === 'door-with-steps') return 1;
  if (kind === 'casement-transom-window') return 2;
  if (kind === 'ribbon-strip-window') return 4;
  if (kind === 'projected-stone-sill-window') return 2;
  if (kind === 'oriel-window') return 3;
  if (kind === 'clerestory-window') return 4;
  if (kind === 'square-bay-window') return 2;
  if (kind === 'bi-fold-door') return 3;
  if (kind === 'deep-reveal-window') return 2;
  if (String(kind).startsWith('tpl-balcony-')) return 3;
  if (DIVISIONS_EXTRA_OFFERED.has(String(kind))) return 3;
  return undefined;
}

export type FacadeSide = 'front' | 'left' | 'right' | 'rear';

export interface FacadeElement {
  id: string;
  /** Which elevation this element belongs to. Undefined = Front (legacy). */
  side?: FacadeSide;
  /** Shared corner piece drawn on two sides (canopy / wrap balcony):
   *  BOQ counts a sharedCornerId once, not once per side. */
  sharedCornerId?: string;
  /** CAD group (Ctrl+G): grouped elements select/move together. */
  groupId?: string;
  kind: ElementKind;
  /** Architectural style variant for windows and doors */
  style?: ElementStyle;
  /** Border frame style variant for windows */
  borderStyle?: WindowBorderStyle;
  /** Railing style variant for balconies */
  railingStyle?: BalconyRailingStyle;
  /** Opening frame style variant for balconies */
  frameStyle?: BalconyFrameStyle;
  label: string;
  /** True once the user edits the label so custom names display crisply on the elevation */
  isCustomLabel: boolean;
  /** Exact 6-digit hex fill/finish colour (e.g. #FFFFFF, #283B54) */
  color: string;
  /** Secondary finish (Diamond Jaali background) */
  secondaryColor?: string;
  /** Accent finish (Diamond Jaali frame) */
  accentColor?: string;
  /** Optional named architectural material swatch (renders colour + distinct texture) */
  materialFinish?: MaterialSwatchId;
  /** When true, element drawing is mirrored horizontally left to right */
  mirrored?: boolean;
  /** When true, element drawing is flipped vertically top to bottom */
  flippedVertical?: boolean;
  /** 3D projection depth & cast shadow intensity (0 = flat, 100 = strong projection) */
  depthShadow?: number;
  /** Push-pull projection from wall face, inches. Undefined = kind default. */
  projectionInches?: number;
  /** Number of vertical panes/divisions for window and door elements (1 to 6) */
  divisions?: number;
  /** Stage 5 curtain treatment (curtain-interior / deep-reveal-window) */
  curtainStyle?: CurtainStyle;
  /** Stage 5 reveal depth, inches from wall face to glass (deep-reveal-window) */
  revealDepthInches?: number;
  /** Recess-box depth inches (front plane to back wall), 0-72. */
  recessDepthInches?: number;
  /** Dynamic-block parameters (v17.70): density/openness/lit/detail values
   *  keyed by param id — see src/lib/dynamicProps.ts. */
  dynamicParams?: Record<string, number>;
  /** Dynamic-block visibility state (v17.70), e.g. Open/Closed/Lit. */
  dynamicState?: string;
  /** Dynamic-block array repeat count 1-6 (v17.70, 2D repeat render). */
  dynamicArray?: number;
  /** Depth switch override (v17.72): 'off' = flat pure 2D for this
   *  element, 'on' = keep 3D look, undefined/'inherit' = global switch. */
  depthOverride?: 'inherit' | 'on' | 'off';
  /** Distance from left edge of plot/building in inches */
  xInches: number;
  /** Bottom edge of element above Ground Level (GL = 0") in inches */
  yInches: number;
  widthInches: number;
  heightInches: number;
}

export interface ElementDefinition {
  kind: ElementKind;
  name: string;
  sizeSummary: string;
  defaultWidthInches: number | 'full';
  defaultHeightInches: number;
  minWidthInches: number;
  minHeightInches: number;
  /** Default sill height above floor FFL when dropped onto a floor band */
  defaultSillInches: number;
}

export const SNAP_GRID_INCHES = 6;

export const ELEMENT_LIBRARY: readonly ElementDefinition[] = [
  {
    kind: 'window',
    name: 'Window',
    sizeSummary: `4'-0" × 4'-0"`,
    defaultWidthInches: 48,
    defaultHeightInches: 48,
    minWidthInches: 18,
    minHeightInches: 18,
    defaultSillInches: 36, // 3'-0" sill, top at 7'-0" lintel
  },
  {
    kind: 'door',
    name: 'Door',
    sizeSummary: `3'-0" × 7'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 84,
    minWidthInches: 24,
    minHeightInches: 60,
    defaultSillInches: 0,
  },
  {
    kind: 'balcony',
    name: 'Balcony',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: FLOOR_CLEAR_INCHES, // Full floor height (10'-0")
    minWidthInches: 36,
    minHeightInches: 60,
    defaultSillInches: 0,
  },
  {
    kind: 'toilet-vent',
    name: 'Toilet vent',
    sizeSummary: `2'-0" × 2'-0"`,
    defaultWidthInches: 24,
    defaultHeightInches: 24,
    minWidthInches: 12,
    minHeightInches: 12,
    defaultSillInches: 60, // 5'-0" sill, top at 7'-0" lintel
  },
  {
    kind: 'rolling-shutter',
    name: 'Rolling shutter',
    sizeSummary: `8'-0" × 8'-0"`,
    defaultWidthInches: 96,
    defaultHeightInches: 96,
    minWidthInches: 36,
    minHeightInches: 60,
    defaultSillInches: 0,
  },
  {
    kind: 'open-parking-bay',
    name: 'Open Parking Bay (Gate + Void)',
    sizeSummary: `12'-0" × 9'-0"`,
    defaultWidthInches: 144,
    defaultHeightInches: 108,
    minWidthInches: 72,
    minHeightInches: 72,
    defaultSillInches: 0,
  },
  {
    kind: 'balcony-back-window-wall',
    name: 'Balcony Back Window Wall',
    sizeSummary: `10'-0" × 10'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 60,
    minHeightInches: 72,
    defaultSillInches: 0,
  },
  {
    kind: 'horizontal-band',
    name: 'Horizontal band',
    sizeSummary: `Full × 1'-0"`,
    defaultWidthInches: 'full',
    defaultHeightInches: 12,
    minWidthInches: 18,
    minHeightInches: 6,
    defaultSillInches: 0,
  },
  {
    kind: 'cornice',
    name: 'Cornice',
    sizeSummary: `Full × 0'-9"`,
    defaultWidthInches: 'full',
    defaultHeightInches: 9,
    minWidthInches: 18,
    minHeightInches: 6,
    defaultSillInches: 0,
  },
  {
    kind: 'vertical-fin',
    name: 'Vertical fin',
    sizeSummary: `1'-0" × 10'-0"`,
    defaultWidthInches: 12,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 6,
    minHeightInches: 12,
    defaultSillInches: 0,
  },
  {
    kind: 'slim-strip',
    name: 'Slim strip',
    sizeSummary: `0'-6" × 10'-0"`,
    defaultWidthInches: 6,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 3,
    minHeightInches: 12,
    defaultSillInches: 0,
  },
  {
    kind: 'parallel-strips',
    name: 'Parallel strips',
    sizeSummary: `3'-0" × 10'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 18,
    minHeightInches: 12,
    defaultSillInches: 0,
  },
  {
    kind: 'horizontal-groove',
    name: 'Horizontal groove',
    sizeSummary: `Full × 0'-3"`,
    defaultWidthInches: 'full',
    defaultHeightInches: 3,
    minWidthInches: 12,
    minHeightInches: 1,
    defaultSillInches: 0,
  },
  {
    kind: 'thin-lines',
    name: 'Thin lines',
    sizeSummary: `Full × 1'-0"`,
    defaultWidthInches: 'full',
    defaultHeightInches: 12,
    minWidthInches: 12,
    minHeightInches: 6,
    defaultSillInches: 0,
  },
  {
    kind: 'decorative-rafters',
    name: 'Decorative rafters',
    sizeSummary: `Full × 1'-0"`,
    defaultWidthInches: 'full',
    defaultHeightInches: 12,
    minWidthInches: 24,
    minHeightInches: 6,
    defaultSillInches: 0,
  },
  {
    kind: 'pergola',
    name: 'Pergola',
    sizeSummary: `8'-0" × 8'-0"`,
    defaultWidthInches: 96,
    defaultHeightInches: 96,
    minWidthInches: 36,
    minHeightInches: 48,
    defaultSillInches: 0,
  },
  {
    kind: 'wall-light',
    name: 'Wall light',
    sizeSummary: `1'-0" × 1'-0"`,
    defaultWidthInches: 12,
    defaultHeightInches: 12,
    minWidthInches: 6,
    minHeightInches: 6,
    defaultSillInches: 60,
  },
  {
    kind: 'up-down-light',
    name: 'Up-down light',
    sizeSummary: `1'-0" × 1'-6"`,
    defaultWidthInches: 12,
    defaultHeightInches: 18,
    minWidthInches: 6,
    minHeightInches: 12,
    defaultSillInches: 60,
  },
  {
    kind: 'concealed-light',
    name: 'Concealed light',
    sizeSummary: `Full × 0'-3"`,
    defaultWidthInches: 'full',
    defaultHeightInches: 3,
    minWidthInches: 12,
    minHeightInches: 1,
    defaultSillInches: 0,
  },
  {
    kind: 'balcony-ceiling-light',
    name: 'Balcony ceiling light',
    sizeSummary: `1'-0" × 0'-6"`,
    defaultWidthInches: 12,
    defaultHeightInches: 6,
    minWidthInches: 6,
    minHeightInches: 3,
    defaultSillInches: 114,
  },
  {
    kind: 'main-gate',
    name: 'Main gate',
    sizeSummary: `10'-0" × 8'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 96,
    minWidthInches: 60,
    minHeightInches: 48,
    defaultSillInches: 0,
  },
  {
    kind: 'wicket-gate',
    name: 'Wicket gate',
    sizeSummary: `3'-0" × 7'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 84,
    minWidthInches: 24,
    minHeightInches: 48,
    defaultSillInches: 0,
  },
  {
    kind: 'compound-wall',
    name: 'Compound wall',
    sizeSummary: `Full × 5'-0"`,
    defaultWidthInches: 'full',
    defaultHeightInches: 60,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'gate-pillar',
    name: 'Gate pillar',
    sizeSummary: `1'-6" × 8'-6"`,
    defaultWidthInches: 18,
    defaultHeightInches: 102,
    minWidthInches: 12,
    minHeightInches: 36,
    defaultSillInches: 0,
  },
  {
    kind: 'plinth-steps',
    name: 'Plinth steps',
    sizeSummary: `6'-0" × 1'-6"`,
    defaultWidthInches: 72,
    defaultHeightInches: 18,
    minWidthInches: 24,
    minHeightInches: 12,
    defaultSillInches: 0,
  },
  {
    kind: 'square-column',
    name: 'Square column',
    sizeSummary: `1'-6" × 10'-0"`,
    defaultWidthInches: 18,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 12,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'round-column',
    name: 'Round column',
    sizeSummary: `1'-6" × 10'-0"`,
    defaultWidthInches: 18,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 12,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'arch',
    name: 'Arch',
    sizeSummary: `6'-0" × 8'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 96,
    minWidthInches: 30,
    minHeightInches: 36,
    defaultSillInches: 0,
  },
  {
    kind: 'cladding-panel',
    name: 'Cladding panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'external-staircase',
    name: 'External staircase',
    sizeSummary: `9'-0" \u00d7 10'-6"`,
    defaultWidthInches: 108,
    defaultHeightInches: 126,
    minWidthInches: 48,
    minHeightInches: 36,
    defaultSillInches: 0,
  },
  {
    kind: 'staircase-mumty',
    name: 'Staircase mumty',
    sizeSummary: `8'-0" × 7'-0"`,
    defaultWidthInches: 96,
    defaultHeightInches: 84,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0,
  },
  {
    kind: 'overhead-water-tank',
    name: 'Overhead water tank',
    sizeSummary: `4'-0" × 4'-0"`,
    defaultWidthInches: 48,
    defaultHeightInches: 48,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'slotted-accent-strip',
    name: 'Slotted accent strip',
    sizeSummary: `1'-0" × 10'-0"`,
    defaultWidthInches: 12,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 6,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'jaali-screen',
    name: 'Jaali screen panel',
    sizeSummary: `3'-0" × 10'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 12,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'nameplate-plaque',
    name: 'Nameplate plaque',
    sizeSummary: `2'-0" × 1'-0"`,
    defaultWidthInches: 24,
    defaultHeightInches: 12,
    minWidthInches: 12,
    minHeightInches: 6,
    defaultSillInches: 54,
  },
  {
    kind: 'planter-box',
    name: 'Planter box',
    sizeSummary: `4'-0" × 2'-6"`,
    defaultWidthInches: 48,
    defaultHeightInches: 30,
    minWidthInches: 18,
    minHeightInches: 18,
    defaultSillInches: 0,
  },
  {
    kind: 'decorative-panel',
    name: 'Decorative panel',
    sizeSummary: `2'-6" × 10'-0"`,
    defaultWidthInches: 30,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 12,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'drop-wall',
    name: 'Drop wall',
    sizeSummary: `8'-0" × 1'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 18,
    minWidthInches: 18,
    minHeightInches: 6,
    defaultSillInches: FLOOR_CLEAR_INCHES - 18,
  },
  {
    kind: 'leaf-jaali-screen',
    name: 'Leaf jaali screen',
    sizeSummary: `3'-0" × 10'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 12,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'gate-transom-grille',
    name: 'Gate transom grille',
    sizeSummary: `10'-0" × 3'-6"`,
    defaultWidthInches: 120,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 12,
    defaultSillInches: FLOOR_CLEAR_INCHES - 42,
  },
  {
    kind: 'exhaust-fan',
    name: 'Circular exhaust fan',
    sizeSummary: `1'-0" dia`,
    defaultWidthInches: 12,
    defaultHeightInches: 12,
    minWidthInches: 6,
    minHeightInches: 6,
    defaultSillInches: 72, // 6'-0" sill, top aligned with 7'-0" lintel
  },
  {
    kind: 'box-bay-window',
    name: '3D Box/Bay Window',
    sizeSummary: `6'-0" × 4'-6"`,
    defaultWidthInches: 72,
    defaultHeightInches: 54,
    minWidthInches: 30,
    minHeightInches: 24,
    defaultSillInches: 36, // 3'-0" sill
  },
  {
    kind: 'corner-l-window',
    name: 'Corner L-Window',
    sizeSummary: `6'-0" × 5'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 60,
    minWidthInches: 30,
    minHeightInches: 24,
    defaultSillInches: 36, // 3'-0" sill
  },
  {
    kind: 'staircase-glazing',
    name: 'Tall Staircase Glazing',
    sizeSummary: `3'-0" × 10'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 18,
    minHeightInches: 48,
    defaultSillInches: 0, // full floor-height glazing strip
  },
  {
    kind: 'louvered-ventilator',
    name: 'Louvered Ventilator',
    sizeSummary: `2'-0" × 1'-6"`,
    defaultWidthInches: 24,
    defaultHeightInches: 18,
    minWidthInches: 12,
    minHeightInches: 12,
    defaultSillInches: 66, // 5'-6" sill, top aligns with 7'-0" lintel
  },
  {
    kind: 'royal-teak-door',
    name: 'Royal Teak Main Door',
    sizeSummary: `4'-0" × 7'-6"`,
    defaultWidthInches: 48,
    defaultHeightInches: 90,
    minWidthInches: 30,
    minHeightInches: 72,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'double-foyer-entrance',
    name: 'Double Foyer Entrance',
    sizeSummary: `8'-0" × 8'-0"`,
    defaultWidthInches: 96,
    defaultHeightInches: 96,
    minWidthInches: 54,
    minHeightInches: 72,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'balcony-glass-slider',
    name: 'Balcony Glass Slider',
    sizeSummary: `8'-0" × 7'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 90,
    minWidthInches: 48,
    minHeightInches: 72,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'ms-vertical-railing',
    name: 'MS Vertical Bar Railing',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0, // floor/balcony FFL base
  },
  {
    kind: 'ms-horizontal-railing',
    name: 'MS Horizontal Pipe Railing',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'cnc-jaali-rail',
    name: 'CNC Jaali Balcony Rail',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'roof-pergola-canopy',
    name: 'Roof Pergola Canopy',
    sizeSummary: `12'-0" × 8'-0"`,
    defaultWidthInches: 144,
    defaultHeightInches: 96,
    minWidthInches: 48,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'staircase-mumty-room',
    name: 'Staircase Mumty Room',
    sizeSummary: `8'-0" × 8'-0"`,
    defaultWidthInches: 96,
    defaultHeightInches: 96,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0,
  },
  {
    kind: 'overhead-water-tank-stand',
    name: 'Overhead Water Tank',
    sizeSummary: `4'-6" × 6'-6"`,
    defaultWidthInches: 54,
    defaultHeightInches: 78,
    minWidthInches: 30,
    minHeightInches: 36,
    defaultSillInches: 0,
  },
  {
    kind: 'ms-wood-sliding-gate',
    name: 'Big Main MS+Wood Sliding Gate',
    sizeSummary: `14'-0" × 6'-6"`,
    defaultWidthInches: 168,
    defaultHeightInches: 78,
    minWidthInches: 72,
    minHeightInches: 48,
    defaultSillInches: 0,
  },
  {
    kind: 'royal-double-swing-gate',
    name: 'Royal Double Swing Gate',
    sizeSummary: `12'-0" × 7'-0"`,
    defaultWidthInches: 144,
    defaultHeightInches: 84,
    minWidthInches: 60,
    minHeightInches: 48,
    defaultSillInches: 0,
  },
  {
    kind: 'pedestrian-wicket-gate',
    name: 'Pedestrian Wicket Gate',
    sizeSummary: `3'-6" × 6'-6"`,
    defaultWidthInches: 42,
    defaultHeightInches: 78,
    minWidthInches: 24,
    minHeightInches: 48,
    defaultSillInches: 0,
  },
  {
    kind: 'compound-wall-panel',
    name: 'Compound Wall Panel',
    sizeSummary: `10'-0" × 5'-6"`,
    defaultWidthInches: 120,
    defaultHeightInches: 66,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'gate-pillar-led-lamp',
    name: 'Gate Pillar + LED Lamp',
    sizeSummary: `1'-6" × 7'-6"`,
    defaultWidthInches: 18,
    defaultHeightInches: 90,
    minWidthInches: 12,
    minHeightInches: 42,
    defaultSillInches: 0,
  },
  {
    kind: 'wall-base-mass',
    name: 'Wall Base/Room Mass',
    sizeSummary: `12'-0" × 10'-0"`,
    defaultWidthInches: 144,
    defaultHeightInches: 120,
    minWidthInches: 36,
    minHeightInches: 36,
    defaultSillInches: 0,
  },
  {
    kind: 'c-channel-box-band',
    name: '3D C-Channel/Box Band',
    sizeSummary: `12'-0" × 10'-0"`,
    defaultWidthInches: 144,
    defaultHeightInches: 120,
    minWidthInches: 36,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'cantilever-slab-leds',
    name: 'Cantilever Slab + LEDs',
    sizeSummary: `12'-0" × 1'-6"`,
    defaultWidthInches: 144,
    defaultHeightInches: 18,
    minWidthInches: 36,
    minHeightInches: 8,
    defaultSillInches: 0,
  },
  {
    kind: 'vertical-ms-louver-fins',
    name: 'Vertical MS Louver Fins',
    sizeSummary: `4'-0" × 10'-0"`,
    defaultWidthInches: 48,
    defaultHeightInches: 120,
    minWidthInches: 12,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'hpl-wood-plank-wall',
    name: 'HPL Wood Plank Wall',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 120,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'travertine-stone-panel',
    name: 'Travertine Stone Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 120,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'exposed-brick-panel',
    name: 'Exposed Brick Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 120,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'triple-casement-window',
    name: 'Triple Casement Window',
    sizeSummary: `6'-0" × 4'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 48,
    minWidthInches: 36,
    minHeightInches: 24,
    defaultSillInches: 36, // 3'-0" sill, top at 7'-0" lintel
  },
  {
    kind: 'four-track-sliding-window',
    name: '4-Track Sliding Window',
    sizeSummary: `8'-0" × 4'-0"`,
    defaultWidthInches: 96,
    defaultHeightInches: 48,
    minWidthInches: 48,
    minHeightInches: 24,
    defaultSillInches: 36, // 3'-0" sill, top at 7'-0" lintel
  },
  {
    kind: 'arched-window',
    name: 'Arched Window',
    sizeSummary: `3'-0" × 5'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 60,
    minWidthInches: 24,
    minHeightInches: 30,
    defaultSillInches: 30, // 2'-6" sill
  },
  {
    kind: 'round-window',
    name: 'Round Window',
    sizeSummary: `2'-6" dia`,
    defaultWidthInches: 30,
    defaultHeightInches: 30,
    minWidthInches: 12,
    minHeightInches: 12,
    defaultSillInches: 48, // 4'-0" sill, centered vertically in upper wall band
  },
  {
    kind: 'slit-window',
    name: 'Slit Window',
    sizeSummary: `1'-0" × 6'-0"`,
    defaultWidthInches: 12,
    defaultHeightInches: 72,
    minWidthInches: 6,
    minHeightInches: 24,
    defaultSillInches: 18, // 1'-6" sill, top at 7'-6"
  },
  {
    kind: 'french-window',
    name: 'French Window',
    sizeSummary: `5'-0" × 7'-0"`,
    defaultWidthInches: 60,
    defaultHeightInches: 84,
    minWidthInches: 36,
    minHeightInches: 60,
    defaultSillInches: 0, // Full-height double casement down to floor FFL
  },
  {
    kind: 'stone-frame-window',
    name: 'Window with Stone Frame',
    sizeSummary: `4'-6" × 4'-6"`,
    defaultWidthInches: 54,
    defaultHeightInches: 54,
    minWidthInches: 30,
    minHeightInches: 30,
    defaultSillInches: 33, // Outer stone sill slightly below 3'-0"
  },
  {
    kind: 'grille-window',
    name: 'Window with Grille',
    sizeSummary: `4'-0" × 4'-0"`,
    defaultWidthInches: 48,
    defaultHeightInches: 48,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 36, // 3'-0" sill, top at 7'-0" lintel
  },
  {
    kind: 'glass-panel-door',
    name: 'Glass Panel Door',
    sizeSummary: `3'-0" × 7'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 84,
    minWidthInches: 24,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'french-door',
    name: 'French Door',
    sizeSummary: `5'-0" × 7'-0"`,
    defaultWidthInches: 60,
    defaultHeightInches: 84,
    minWidthInches: 36,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'door-with-sidelights',
    name: 'Door with Side Lights',
    sizeSummary: `5'-6" × 7'-0"`,
    defaultWidthInches: 66,
    defaultHeightInches: 84,
    minWidthInches: 42,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'door-with-steps',
    name: 'Door with Steps',
    sizeSummary: `3'-6" × 7'-6"`,
    defaultWidthInches: 42,
    defaultHeightInches: 90,
    minWidthInches: 24,
    minHeightInches: 66,
    defaultSillInches: 0, // Base sits at floor/ground line with 2 steps below door
  },
  {
    kind: 'sectional-garage-door',
    name: 'Sectional Garage Door',
    sizeSummary: `10'-0" × 8'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 96,
    minWidthInches: 60,
    minHeightInches: 66,
    defaultSillInches: 0, // FFL / garage floor base
  },
  {
    kind: 'bi-fold-gate',
    name: 'Bi-Fold Gate',
    sizeSummary: `12'-0" × 6'-0"`,
    defaultWidthInches: 144,
    defaultHeightInches: 72,
    minWidthInches: 60,
    minHeightInches: 48,
    defaultSillInches: 0, // Ground level Compound Zone
  },
  {
    kind: 'sliding-gate',
    name: 'Sliding Gate',
    sizeSummary: `12'-0" × 6'-0"`,
    defaultWidthInches: 144,
    defaultHeightInches: 72,
    minWidthInches: 60,
    minHeightInches: 48,
    defaultSillInches: 0, // Ground level Compound Zone
  },
  {
    kind: 'double-swing-gate',
    name: 'Double Swing Gate',
    sizeSummary: `12'-0" × 6'-0"`,
    defaultWidthInches: 144,
    defaultHeightInches: 72,
    minWidthInches: 60,
    minHeightInches: 48,
    defaultSillInches: 0, // Ground level Compound Zone
  },
  {
    kind: 'cantilever-balcony',
    name: 'Cantilever Balcony (glass railing)',
    sizeSummary: `10'-0" × 10'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 120,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'juliet-balcony',
    name: 'Juliet Balcony',
    sizeSummary: `5'-0" × 7'-0"`,
    defaultWidthInches: 60,
    defaultHeightInches: 84,
    minWidthInches: 30,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'planter-edge-balcony',
    name: 'Balcony with Planter Edge',
    sizeSummary: `10'-0" × 10'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 120,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'corner-balcony',
    name: 'Corner Balcony',
    sizeSummary: `10'-0" × 10'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 120,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'pergola-top-balcony',
    name: 'Balcony with Pergola Top',
    sizeSummary: `10'-0" × 10'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 120,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'ss-pipe-railing',
    name: 'SS Pipe Railing',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0, // floor/balcony FFL base
  },
  {
    kind: 'frameless-glass-railing',
    name: 'Glass Railing Frameless',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0, // floor/balcony FFL base
  },
  {
    kind: 'stone-baluster-railing',
    name: 'Stone Baluster Railing',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0, // floor/balcony FFL base
  },
  {
    kind: 'wooden-slat-railing',
    name: 'Wooden Slat Railing',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0, // floor/balcony FFL base
  },
  {
    kind: 'random-rubble-stone-panel',
    name: 'Stone Cladding Panel (random rubble)',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'wpc-wood-panel',
    name: 'Wood-look WPC Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'acp-panel',
    name: 'Aluminium Composite Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'cement-texture-panel',
    name: 'Cement Texture Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'vertical-groove-panel',
    name: 'Vertical Groove Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'horizontal-slat-panel',
    name: 'Horizontal Slat Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'tile-cladding-panel',
    name: 'Tile Cladding Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'terracotta-panel',
    name: 'Terracotta Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'metal-mesh-panel',
    name: 'Metal Mesh Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'sloped-tile-roof',
    name: 'Sloped Tile Roof Section',
    sizeSummary: `12'-0" × 6'-0"`,
    defaultWidthInches: 144,
    defaultHeightInches: 72,
    minWidthInches: 48,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'lift-headroom',
    name: 'Lift Headroom',
    sizeSummary: `6'-0" × 8'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 96,
    minWidthInches: 42,
    minHeightInches: 60,
    defaultSillInches: 0,
  },
  {
    kind: 'ac-outdoor-unit',
    name: 'AC Outdoor Unit',
    sizeSummary: `3'-0" × 2'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 24,
    minWidthInches: 24,
    minHeightInches: 18,
    defaultSillInches: 72,
  },
  {
    kind: 'cctv-camera',
    name: 'CCTV Camera',
    sizeSummary: `1'-0" × 1'-0"`,
    defaultWidthInches: 12,
    defaultHeightInches: 12,
    minWidthInches: 6,
    minHeightInches: 6,
    defaultSillInches: 96,
  },
  {
    kind: 'letter-box',
    name: 'Letter Box',
    sizeSummary: `1'-6" × 2'-0"`,
    defaultWidthInches: 18,
    defaultHeightInches: 24,
    minWidthInches: 12,
    minHeightInches: 12,
    defaultSillInches: 48,
  },
  {
    kind: 'rainwater-pipe',
    name: 'Rainwater Pipe',
    sizeSummary: `0'-6" × 10'-0"`,
    defaultWidthInches: 6,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 3,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'sunshade-chajja',
    name: 'Sunshade/Chajja',
    sizeSummary: `4'-0" × 1'-0"`,
    defaultWidthInches: 48,
    defaultHeightInches: 12,
    minWidthInches: 18,
    minHeightInches: 6,
    defaultSillInches: 84, // 7'-0" lintel height over standard window/door
  },
  {
    kind: 'ventilator-block',
    name: 'Ventilator Block',
    sizeSummary: `2'-0" × 2'-0"`,
    defaultWidthInches: 24,
    defaultHeightInches: 24,
    minWidthInches: 12,
    minHeightInches: 12,
    defaultSillInches: 60, // 5'-0" sill, top aligned with 7'-0" lintel
  },
  {
    kind: 'skylight',
    name: 'Skylight',
    sizeSummary: `4'-0" × 4'-0"`,
    defaultWidthInches: 48,
    defaultHeightInches: 48,
    minWidthInches: 24,
    minHeightInches: 18,
    defaultSillInches: 0,
  },
  {
    kind: 'solar-panel',
    name: 'Solar Panel',
    sizeSummary: `6'-0" × 4'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 48,
    minWidthInches: 30,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'awning-window',
    name: 'Awning Window',
    sizeSummary: `4'-0" × 3'-0"`,
    defaultWidthInches: 48,
    defaultHeightInches: 36,
    minWidthInches: 18,
    minHeightInches: 18,
    defaultSillInches: 48, // 4'-0" sill, top at 7'-0" lintel
  },
  {
    kind: 'fixed-picture-window',
    name: 'Fixed Picture Window',
    sizeSummary: `6'-0" × 5'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 60,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 24, // 2'-0" sill, top at 7'-0" lintel
  },
  {
    kind: 'deep-reveal-window',
    name: 'Deep Reveal Window',
    sizeSummary: `4'-6" × 5'-0" · 9" reveal`,
    defaultWidthInches: 54,
    defaultHeightInches: 60,
    minWidthInches: 30,
    minHeightInches: 36,
    defaultSillInches: 24, // 2'-0" sill, top at 7'-0" lintel
  },
  {
    kind: 'curtain-interior',
    name: 'Curtains + Interior (behind glass)',
    sizeSummary: `5'-0" × 4'-6" overlay`,
    defaultWidthInches: 60,
    defaultHeightInches: 54,
    minWidthInches: 24,
    minHeightInches: 30,
    defaultSillInches: 30, // drop over a window; top at 7'-0" lintel
  },
  {
    kind: 'casement-transom-window',
    name: 'Casement Window with Transom',
    sizeSummary: `4'-0" × 6'-0"`,
    defaultWidthInches: 48,
    defaultHeightInches: 72,
    minWidthInches: 24,
    minHeightInches: 36,
    defaultSillInches: 24, // 2'-0" sill, top at 8'-0" transom head
  },
  {
    kind: 'ribbon-strip-window',
    name: 'Ribbon Strip Window',
    sizeSummary: `12'-0" × 2'-0"`,
    defaultWidthInches: 144,
    defaultHeightInches: 24,
    minWidthInches: 48,
    minHeightInches: 12,
    defaultSillInches: 60, // 5'-0" sill, top at 7'-0" lintel
  },
  {
    kind: 'projected-stone-sill-window',
    name: 'Projected Window with Stone Sill',
    sizeSummary: `4'-0" × 4'-6"`,
    defaultWidthInches: 48,
    defaultHeightInches: 54,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 33, // Projecting stone sill slightly below 3'-0"
  },
  {
    kind: 'dutch-door',
    name: 'Dutch Door',
    sizeSummary: `3'-0" × 7'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 84,
    minWidthInches: 24,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'flush-grooved-door',
    name: 'Flush Grooved Door',
    sizeSummary: `3'-0" × 7'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 84,
    minWidthInches: 24,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'steel-security-door',
    name: 'Steel Security Door',
    sizeSummary: `3'-0" × 7'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 84,
    minWidthInches: 24,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'louvered-door',
    name: 'Louvered Door',
    sizeSummary: `2'-6" × 7'-0"`,
    defaultWidthInches: 30,
    defaultHeightInches: 84,
    minWidthInches: 24,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'arched-top-door',
    name: 'Arched Top Door',
    sizeSummary: `3'-0" × 7'-6"`,
    defaultWidthInches: 36,
    defaultHeightInches: 90,
    minWidthInches: 24,
    minHeightInches: 66,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'laser-cut-jaali-gate',
    name: 'Laser-Cut Jaali Gate',
    sizeSummary: `10'-0" × 6'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 72,
    minWidthInches: 48,
    minHeightInches: 48,
    defaultSillInches: 0, // Ground level Compound Zone
  },
  {
    kind: 'wooden-plank-gate',
    name: 'Wooden Plank Gate',
    sizeSummary: `10'-0" × 6'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 72,
    minWidthInches: 48,
    minHeightInches: 48,
    defaultSillInches: 0, // Ground level Compound Zone
  },
  {
    kind: 'corrugated-sheet-gate',
    name: 'Corrugated Sheet Gate',
    sizeSummary: `8'-0" × 6'-0"`,
    defaultWidthInches: 96,
    defaultHeightInches: 72,
    minWidthInches: 48,
    minHeightInches: 48,
    defaultSillInches: 0, // Ground level Compound Zone
  },
  {
    kind: 'telescopic-sliding-gate',
    name: 'Telescopic Sliding Gate',
    sizeSummary: `12'-0" × 6'-0"`,
    defaultWidthInches: 144,
    defaultHeightInches: 72,
    minWidthInches: 60,
    minHeightInches: 48,
    defaultSillInches: 0, // Ground level Compound Zone
  },
  {
    kind: 'arched-top-gate',
    name: 'Arched Top Gate',
    sizeSummary: `10'-0" × 7'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 84,
    minWidthInches: 60,
    minHeightInches: 54,
    defaultSillInches: 0, // Ground level Compound Zone
  },
  {
    kind: 'curved-balcony',
    name: 'Curved Balcony',
    sizeSummary: `10'-0" × 10'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 120,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'privacy-screen-balcony',
    name: 'Balcony with Privacy Screen',
    sizeSummary: `10'-0" × 10'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 120,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'double-height-balcony',
    name: 'Double-Height Balcony',
    sizeSummary: `10'-0" × 20'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 240,
    minWidthInches: 48,
    minHeightInches: 120,
    defaultSillInches: 0, // FFL base spanning two floors
  },
  {
    kind: 'bay-balcony',
    name: 'Bay Balcony',
    sizeSummary: `10'-0" × 10'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 120,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'ac-ledge-balcony',
    name: 'Balcony with AC Ledge',
    sizeSummary: `10'-0" × 10'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 120,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'ms-square-tube-railing',
    name: 'MS Square Tube Railing',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0, // floor/balcony FFL base
  },
  {
    kind: 'wire-rope-railing',
    name: 'Wire Rope Railing',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0, // floor/balcony FFL base
  },
  {
    kind: 'perforated-sheet-railing',
    name: 'Perforated Sheet Railing',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0, // floor/balcony FFL base
  },
  {
    kind: 'diagonal-cross-railing',
    name: 'Diagonal Cross Railing',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0, // floor/balcony FFL base
  },
  {
    kind: 'glass-handrail-railing',
    name: 'Glass Railing with Handrail',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0, // floor/balcony FFL base
  },
  {
    kind: 'fluted-stone-panel',
    name: 'Fluted Stone Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'stacked-stone-panel',
    name: 'Stacked Stone Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'brick-jaali-panel',
    name: 'Brick Jaali Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'marble-panel',
    name: 'Marble Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'granite-panel',
    name: 'Granite Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'gable-roof-section',
    name: 'Gable Roof Section',
    sizeSummary: `12'-0" × 6'-0"`,
    defaultWidthInches: 144,
    defaultHeightInches: 72,
    minWidthInches: 48,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'hip-roof-section',
    name: 'Hip Roof Section',
    sizeSummary: `12'-0" × 6'-0"`,
    defaultWidthInches: 144,
    defaultHeightInches: 72,
    minWidthInches: 48,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'roof-terrace-planter',
    name: 'Roof Terrace Planter',
    sizeSummary: `8'-0" × 2'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 30,
    minWidthInches: 30,
    minHeightInches: 18,
    defaultSillInches: 0,
  },
  {
    kind: 'solar-water-heater',
    name: 'Solar Water Heater',
    sizeSummary: `6'-0" × 4'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 48,
    minWidthInches: 36,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'roof-access-hatch',
    name: 'Roof Access Hatch',
    sizeSummary: `3'-0" × 3'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 36,
    minWidthInches: 18,
    minHeightInches: 18,
    defaultSillInches: 0,
  },
  {
    kind: 'beam-projection',
    name: 'Beam Projection',
    sizeSummary: `10'-0" × 1'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 12,
    minWidthInches: 24,
    minHeightInches: 6,
    defaultSillInches: 0,
  },
  {
    kind: 'pilaster',
    name: 'Pilaster',
    sizeSummary: `1'-6" × 10'-0"`,
    defaultWidthInches: 18,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 9,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'column-capital',
    name: 'Column Capital',
    sizeSummary: `2'-6" × 1'-0"`,
    defaultWidthInches: 30,
    defaultHeightInches: 12,
    minWidthInches: 12,
    minHeightInches: 6,
    defaultSillInches: FLOOR_CLEAR_INCHES - 12,
  },
  {
    kind: 'plinth-band',
    name: 'Plinth Band',
    sizeSummary: `Full × 1'-6"`,
    defaultWidthInches: 'full',
    defaultHeightInches: 18,
    minWidthInches: 24,
    minHeightInches: 6,
    defaultSillInches: 0,
  },
  {
    kind: 'corner-pillar-groove',
    name: 'Corner Pillar with Groove',
    sizeSummary: `2'-0" × 10'-0"`,
    defaultWidthInches: 24,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 12,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'hopper-window',
    name: 'Hopper Window',
    sizeSummary: `3'-0" × 2'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 24,
    minWidthInches: 18,
    minHeightInches: 12,
    defaultSillInches: 60, // 5'-0" sill, top at 7'-0" lintel
  },
  {
    kind: 'tilt-and-turn-window',
    name: 'Tilt-and-Turn Window',
    sizeSummary: `3'-0" × 4'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 48,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 36, // 3'-0" sill, top at 7'-0" lintel
  },
  {
    kind: 'oriel-window',
    name: 'Oriel Window',
    sizeSummary: `5'-0" × 5'-0"`,
    defaultWidthInches: 60,
    defaultHeightInches: 60,
    minWidthInches: 30,
    minHeightInches: 36,
    defaultSillInches: 30, // 2'-6" sill including supporting corbels
  },
  {
    kind: 'clerestory-window',
    name: 'Clerestory Window',
    sizeSummary: `8'-0" × 1'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 18,
    minWidthInches: 36,
    minHeightInches: 12,
    defaultSillInches: 96, // 8'-0" high sill near ceiling level
  },
  {
    kind: 'square-bay-window',
    name: 'Square Bay Window',
    sizeSummary: `6'-0" × 4'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 48,
    minWidthInches: 36,
    minHeightInches: 24,
    defaultSillInches: 36, // 3'-0" sill
  },
  {
    kind: 'pivot-door',
    name: 'Pivot Door',
    sizeSummary: `4'-0" × 8'-0"`,
    defaultWidthInches: 48,
    defaultHeightInches: 96,
    minWidthInches: 30,
    minHeightInches: 72,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'bi-fold-door',
    name: 'Bi-Fold Door',
    sizeSummary: `6'-0" × 7'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 84,
    minWidthInches: 36,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'pocket-sliding-door',
    name: 'Pocket Sliding Door',
    sizeSummary: `3'-0" × 7'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 84,
    minWidthInches: 24,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'six-panel-door',
    name: 'Six-Panel Door',
    sizeSummary: `3'-0" × 7'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 84,
    minWidthInches: 24,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'vision-slit-door',
    name: 'Door with Vision Slit',
    sizeSummary: `3'-0" × 7'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 84,
    minWidthInches: 24,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'picket-gate',
    name: 'Picket Gate',
    sizeSummary: `8'-0" × 5'-0"`,
    defaultWidthInches: 96,
    defaultHeightInches: 60,
    minWidthInches: 36,
    minHeightInches: 36,
    defaultSillInches: 0, // Ground level Compound Zone
  },
  {
    kind: 'mesh-gate',
    name: 'Mesh Gate',
    sizeSummary: `10'-0" × 6'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 72,
    minWidthInches: 48,
    minHeightInches: 48,
    defaultSillInches: 0, // Ground level Compound Zone
  },
  {
    kind: 'cantilever-gate',
    name: 'Cantilever Gate',
    sizeSummary: `12'-0" × 6'-0"`,
    defaultWidthInches: 144,
    defaultHeightInches: 72,
    minWidthInches: 72,
    minHeightInches: 48,
    defaultSillInches: 0, // Ground level Compound Zone
  },
  {
    kind: 'garden-gate',
    name: 'Garden Gate',
    sizeSummary: `3'-0" × 4'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 48,
    minWidthInches: 24,
    minHeightInches: 30,
    defaultSillInches: 0, // Ground level Compound Zone
  },
  {
    kind: 'recessed-balcony',
    name: 'Recessed Balcony',
    sizeSummary: `10'-0" × 10'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 120,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'jaali-front-balcony',
    name: 'Balcony with Jaali Front',
    sizeSummary: `10'-0" × 10'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 120,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'terrace-balcony',
    name: 'Terrace Balcony',
    sizeSummary: `14'-0" × 10'-0"`,
    defaultWidthInches: 168,
    defaultHeightInches: 120,
    minWidthInches: 72,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'pergola-planter-balcony',
    name: 'Balcony with Pergola and Planter',
    sizeSummary: `10'-0" × 10'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 120,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'cast-iron-ornate-railing',
    name: 'Cast Iron Ornate Railing',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0, // floor/balcony FFL base
  },
  {
    kind: 'wood-ms-hybrid-railing',
    name: 'Wood and MS Hybrid Railing',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0, // floor/balcony FFL base
  },
  {
    kind: 'glass-posts-railing',
    name: 'Glass Railing with Posts',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0, // floor/balcony FFL base
  },
  {
    kind: 'ms-flat-bar-railing',
    name: 'MS Flat Bar Railing',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0, // floor/balcony FFL base
  },
  {
    kind: 'chain-link-railing',
    name: 'Chain Link Railing',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0, // floor/balcony FFL base
  },
  {
    kind: 'sandstone-panel',
    name: 'Sandstone Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 120,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'kota-stone-panel',
    name: 'Kota Stone Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 120,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'laminate-panel',
    name: 'Laminate Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 120,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'concrete-board-panel',
    name: 'Concrete Board Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 120,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'shingle-panel',
    name: 'Shingle Panel',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 120,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'chimney',
    name: 'Chimney',
    sizeSummary: `2'-0" × 6'-0"`,
    defaultWidthInches: 24,
    defaultHeightInches: 72,
    minWidthInches: 12,
    minHeightInches: 24,
    defaultSillInches: 0, // Roof parapet top
  },
  {
    kind: 'roof-vent',
    name: 'Roof Vent',
    sizeSummary: `2'-0" × 2'-0"`,
    defaultWidthInches: 24,
    defaultHeightInches: 24,
    minWidthInches: 12,
    minHeightInches: 12,
    defaultSillInches: 0, // Roof parapet top
  },
  {
    kind: 'terrace-shade-sail',
    name: 'Terrace Shade Sail',
    sizeSummary: `10'-0" × 6'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 72,
    minWidthInches: 48,
    minHeightInches: 36,
    defaultSillInches: 0, // Roof parapet top
  },
  {
    kind: 'guard-room',
    name: 'Guard Room',
    sizeSummary: `6'-0" × 8'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 96,
    minWidthInches: 42,
    minHeightInches: 60,
    defaultSillInches: 0, // Ground level
  },
  {
    kind: 'car-porch',
    name: 'Car Porch',
    sizeSummary: `10'-0" × 8'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 96,
    minWidthInches: 60,
    minHeightInches: 60,
    defaultSillInches: 0, // Ground level
  },
  {
    kind: 'parking-shed',
    name: 'Parking Shed',
    sizeSummary: `10'-0" × 7'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 84,
    minWidthInches: 60,
    minHeightInches: 60,
    defaultSillInches: 0, // Ground level
  },
  {
    kind: 'ac-grill-enclosure',
    name: 'AC Grill Enclosure',
    sizeSummary: `4'-0" × 3'-0"`,
    defaultWidthInches: 48,
    defaultHeightInches: 36,
    minWidthInches: 24,
    minHeightInches: 18,
    defaultSillInches: 72, // Wall-mounted upper height
  },
  {
    kind: 'electrical-meter-box',
    name: 'Electrical Meter Box',
    sizeSummary: `2'-0" × 3'-0"`,
    defaultWidthInches: 24,
    defaultHeightInches: 36,
    minWidthInches: 14,
    minHeightInches: 18,
    defaultSillInches: 48, // Wall-mounted chest height
  },
  {
    kind: 'cantilever-slab-projection',
    name: 'Cantilever Slab Projection',
    sizeSummary: `10'-0" × 3'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 36,
    minWidthInches: 36,
    minHeightInches: 12,
    defaultSillInches: 0, // Slab band height
  },
  {
    kind: 'drop-beam',
    name: 'Drop Beam',
    sizeSummary: `8'-0" × 1'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 18,
    minWidthInches: 24,
    minHeightInches: 8,
    defaultSillInches: 0, // Underside of floor slab
  },
  {
    kind: 'architrave-band',
    name: 'Architrave Band',
    sizeSummary: `10'-0" × 1'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 12,
    minWidthInches: 24,
    minHeightInches: 6,
    defaultSillInches: 84, // Above window/door openings
  },
  {
    kind: 'stone-quoin-corner',
    name: 'Stone Quoin Corner',
    sizeSummary: `2'-0" × 10'-0"`,
    defaultWidthInches: 24,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 12,
    minHeightInches: 24,
    defaultSillInches: 0, // Floor base at building corner
  },
  {
    kind: 'continuous-lintel-band',
    name: 'Continuous Lintel Band',
    sizeSummary: `Full × 0'-9"`,
    defaultWidthInches: 'full',
    defaultHeightInches: 9,
    minWidthInches: 24,
    minHeightInches: 5,
    defaultSillInches: 84, // Continuous lintel above openings
  },
  {
    kind: 'bicycle-stand',
    name: 'Bicycle Stand',
    sizeSummary: `6'-0" × 3'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 36,
    minWidthInches: 36,
    minHeightInches: 24,
    defaultSillInches: 0, // Ground level
  },
  {
    kind: 'outdoor-bench',
    name: 'Outdoor Bench',
    sizeSummary: `5'-0" × 2'-0"`,
    defaultWidthInches: 60,
    defaultHeightInches: 24,
    minWidthInches: 36,
    minHeightInches: 18,
    defaultSillInches: 0, // Ground level
  },
  {
    kind: 'dustbin-enclosure',
    name: 'Dustbin Enclosure',
    sizeSummary: `3'-0" × 4'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 48,
    minWidthInches: 24,
    minHeightInches: 30,
    defaultSillInches: 0, // Ground level
  },
  {
    kind: 'clothes-drying-stand',
    name: 'Clothes Drying Stand',
    sizeSummary: `6'-0" × 4'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 48,
    minWidthInches: 36,
    minHeightInches: 28,
    defaultSillInches: 0, // Balcony/floor level
  },
  {
    kind: 'storage-box-balcony',
    name: 'Balcony with Storage Box',
    sizeSummary: `10'-0" × 10'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 120,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'swing-balcony',
    name: 'Balcony with Swing',
    sizeSummary: `10'-0" × 10'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 120,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'bar-counter-balcony',
    name: 'Balcony with Bar Counter',
    sizeSummary: `10'-0" × 10'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 120,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'french-door-balcony',
    name: 'Balcony with French Doors',
    sizeSummary: `10'-0" × 10'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 120,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0, // FFL base
  },
  {
    kind: 'corner-window-wrap',
    name: 'Corner Wrap Window',
    sizeSummary: `6'-0" × 4'-6"`,
    defaultWidthInches: 72,
    defaultHeightInches: 54,
    minWidthInches: 36,
    minHeightInches: 24,
    defaultSillInches: 36, // 3'-0" sill, top at 7'-6" lintel
  },
  {
    kind: 'skylight-window',
    name: 'Skylight Window',
    sizeSummary: `4'-0" × 2'-0"`,
    defaultWidthInches: 48,
    defaultHeightInches: 24,
    minWidthInches: 24,
    minHeightInches: 12,
    defaultSillInches: 84, // high wall slot, top at 9'-0"
  },
  {
    kind: 'louvered-top-window',
    name: 'Louvered Top Window',
    sizeSummary: `4'-0" × 5'-0"`,
    defaultWidthInches: 48,
    defaultHeightInches: 60,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 36, // 3'-0" sill, louvered top vent
  },
  {
    kind: 'carved-teak-door',
    name: 'Carved Teak Door',
    sizeSummary: `3'-6" × 7'-0"`,
    defaultWidthInches: 42,
    defaultHeightInches: 84,
    minWidthInches: 30,
    minHeightInches: 72,
    defaultSillInches: 0,
  },
  {
    kind: 'glass-pivot-door',
    name: 'Glass Pivot Door',
    sizeSummary: `4'-0" × 8'-0"`,
    defaultWidthInches: 48,
    defaultHeightInches: 96,
    minWidthInches: 36,
    minHeightInches: 72,
    defaultSillInches: 0,
  },
  {
    kind: 'arched-double-door',
    name: 'Arched Double Door',
    sizeSummary: `5'-0" × 8'-0"`,
    defaultWidthInches: 60,
    defaultHeightInches: 96,
    minWidthInches: 48,
    minHeightInches: 84,
    defaultSillInches: 0,
  },
  {
    kind: 'ms-designer-gate',
    name: 'MS Designer Gate',
    sizeSummary: `8'-0" × 7'-0"`,
    defaultWidthInches: 96,
    defaultHeightInches: 84,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0,
  },
  {
    kind: 'wood-steel-combo-gate',
    name: 'Wood & Steel Combo Gate',
    sizeSummary: `8'-0" × 7'-0"`,
    defaultWidthInches: 96,
    defaultHeightInches: 84,
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0,
  },
  {
    kind: 'hanging-planter-balcony',
    name: 'Hanging Planter Balcony',
    sizeSummary: `6'-0" × 10'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: FLOOR_CLEAR_INCHES, // Full floor height (10'-0")
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0,
  },
  {
    kind: 'glass-corner-balcony',
    name: 'Glass Corner Balcony',
    sizeSummary: `7'-0" × 10'-0"`,
    defaultWidthInches: 84,
    defaultHeightInches: FLOOR_CLEAR_INCHES, // Full floor height (10'-0")
    minWidthInches: 48,
    minHeightInches: 60,
    defaultSillInches: 0,
  },
  {
    kind: 'bamboo-railing',
    name: 'Bamboo Railing',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0, // floor/balcony FFL base
  },
  {
    kind: 'terracotta-jaali-railing',
    name: 'Terracotta Jaali Railing',
    sizeSummary: `8'-0" × 3'-6"`,
    defaultWidthInches: 96,
    defaultHeightInches: 42,
    minWidthInches: 24,
    minHeightInches: 24,
    defaultSillInches: 0, // floor/balcony FFL base
  },
  {
    kind: 'sandstone-jaali-panel',
    name: 'Sandstone Jaali Panel',
    sizeSummary: `4'-0" × 10'-0"`,
    defaultWidthInches: 48,
    defaultHeightInches: FLOOR_CLEAR_INCHES, // Full floor height (10'-0")
    minWidthInches: 24,
    minHeightInches: 48,
    defaultSillInches: 0,
  },
  {
    kind: 'diamond-jaali-panel',
    name: 'Diamond Jaali Panel',
    sizeSummary: `3'-0" × 10'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 18,
    minHeightInches: 36,
    defaultSillInches: 0,
  },
  {
    kind: 'wood-plank-cladding',
    name: 'Wood Plank Cladding',
    sizeSummary: `4'-0" × 10'-0"`,
    defaultWidthInches: 48,
    defaultHeightInches: FLOOR_CLEAR_INCHES, // Full floor height (10'-0")
    minWidthInches: 24,
    minHeightInches: 48,
    defaultSillInches: 0,
  },
  {
    kind: 'roof-garden-bed',
    name: 'Roof Garden Bed',
    sizeSummary: `6'-0" × 2'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 24,
    minWidthInches: 36,
    minHeightInches: 12,
    defaultSillInches: 0, // terrace floor base
  },
  {
    kind: 'terrace-pergola-roof',
    name: 'Terrace Pergola Roof',
    sizeSummary: `10'-0" × 1'-0"`,
    defaultWidthInches: 120,
    defaultHeightInches: 12,
    minWidthInches: 48,
    minHeightInches: 6,
    defaultSillInches: 0, // sits on terrace pergola posts
  },
  {
    kind: 'corner-column-cladding',
    name: 'Corner Column Cladding',
    sizeSummary: `1'-6" × 10'-0"`,
    defaultWidthInches: 18,
    defaultHeightInches: FLOOR_CLEAR_INCHES, // Full floor height (10'-0")
    minWidthInches: 12,
    minHeightInches: 48,
    defaultSillInches: 0,
  },
  {
    kind: 'stepped-parapet-band',
    name: 'Stepped Parapet Band',
    sizeSummary: `Full × 2'-0"`,
    defaultWidthInches: 'full',
    defaultHeightInches: 24,
    minWidthInches: 18,
    minHeightInches: 12,
    defaultSillInches: 0,
  },
  {
    kind: 'house-number-plaque',
    name: 'House Number Plaque',
    sizeSummary: `2'-0" × 1'-0"`,
    defaultWidthInches: 24,
    defaultHeightInches: 12,
    minWidthInches: 12,
    minHeightInches: 6,
    defaultSillInches: 60, // 5'-0" eye-level sill
  },
  {
    kind: 'wall-mounted-planter',
    name: 'Wall-Mounted Planter',
    sizeSummary: `3'-0" × 1'-6"`,
    defaultWidthInches: 36,
    defaultHeightInches: 18,
    minWidthInches: 18,
    minHeightInches: 12,
    defaultSillInches: 48, // 4'-0" sill
  },
  {
    kind: 'sloped-canopy-roof',
    name: 'Sloped Canopy Roof',
    sizeSummary: `Full × 3'-6"`,
    defaultWidthInches: 'full',
    defaultHeightInches: 42,
    minWidthInches: 96,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'corner-wrap-balcony',
    name: 'Corner Wrap Balcony',
    sizeSummary: `Full × 10'-0"`,
    defaultWidthInches: 'full',
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 96,
    minHeightInches: 72,
    defaultSillInches: 0,
  },
  {
    kind: 'stone-pillar-band',
    name: 'Stone Pillar Band',
    sizeSummary: `1'-6" × 10'-0"`,
    defaultWidthInches: 18,
    defaultHeightInches: FLOOR_CLEAR_INCHES,
    minWidthInches: 12,
    minHeightInches: 48,
    defaultSillInches: 0,
  },
  {
    kind: 'hanging-planter',
    name: 'Hanging Planter',
    sizeSummary: `3'-0" × 3'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 36,
    minWidthInches: 18,
    minHeightInches: 18,
    defaultSillInches: 72,
  },
  {
    kind: 'planter-bed',
    name: 'Planter Bed',
    sizeSummary: `Full × 3'-0"`,
    defaultWidthInches: 'full',
    defaultHeightInches: 36,
    minWidthInches: 48,
    minHeightInches: 18,
    defaultSillInches: 0,
  },
  {
    kind: 'tropical-plant',
    name: 'Tropical Plant',
    sizeSummary: `3'-0" × 4'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 48,
    minWidthInches: 18,
    minHeightInches: 24,
    defaultSillInches: 0,
  },
  {
    kind: 'lawn-strip',
    name: 'Lawn Strip',
    sizeSummary: `Full × 1'-6"`,
    defaultWidthInches: 'full',
    defaultHeightInches: 18,
    minWidthInches: 48,
    minHeightInches: 6,
    defaultSillInches: 0,
  },
  {
    kind: 'road-curb',
    name: 'Road & Curb',
    sizeSummary: `Full × 1'-0"`,
    defaultWidthInches: 'full',
    defaultHeightInches: 12,
    minWidthInches: 48,
    minHeightInches: 6,
    defaultSillInches: 0,
  },
  {
    kind: 'landscape-tree',
    name: 'Landscape Tree',
    sizeSummary: `6'-0" × 15'-0"`,
    defaultWidthInches: 72,
    defaultHeightInches: 180,
    minWidthInches: 36,
    minHeightInches: 72,
    defaultSillInches: 0,
  },
  {
    kind: 'neem-tree',
    name: 'Neem Tree',
    sizeSummary: `8'-0" × 16'-0"`,
    defaultWidthInches: 96,
    defaultHeightInches: 192,
    minWidthInches: 48,
    minHeightInches: 96,
    defaultSillInches: 0,
  },
  {
    kind: 'palm-tree',
    name: 'Palm Tree',
    sizeSummary: `7'-0" × 18'-0"`,
    defaultWidthInches: 84,
    defaultHeightInches: 216,
    minWidthInches: 48,
    minHeightInches: 108,
    defaultSillInches: 0,
  },
  {
    kind: 'bougainvillea',
    name: 'Bougainvillea',
    sizeSummary: `5'-0" × 7'-0"`,
    defaultWidthInches: 60,
    defaultHeightInches: 84,
    minWidthInches: 30,
    minHeightInches: 42,
    defaultSillInches: 0,
  },
  {
    kind: 'shrub-plant',
    name: 'Shrub Plant',
    sizeSummary: `3'-0" × 3'-0"`,
    defaultWidthInches: 36,
    defaultHeightInches: 36,
    minWidthInches: 18,
    minHeightInches: 18,
    defaultSillInches: 0,
  },
  {
    kind: 'bollard-light',
    name: 'Bollard Light',
    sizeSummary: `1'-0" × 3'-0"`,
    defaultWidthInches: 12,
    defaultHeightInches: 36,
    minWidthInches: 6,
    minHeightInches: 18,
    defaultSillInches: 0,
  },
  {
    kind: 'entrance-steps',
    name: 'Entrance Steps',
    sizeSummary: `6'-0" × 1'-6"`,
    defaultWidthInches: 72,
    defaultHeightInches: 18,
    minWidthInches: 36,
    minHeightInches: 12,
    defaultSillInches: 0,
  },
  {
    kind: 'corbel',
    name: 'Corbel',
    sizeSummary: `1'-0" × 1'-6"`,
    defaultWidthInches: 12,
    defaultHeightInches: 18,
    minWidthInches: 6,
    minHeightInches: 12,
    defaultSillInches: 96,
  },
  {
    kind: 'corbel-row',
    name: 'Corbel Row',
    sizeSummary: `Full × 1'-6"`,
    defaultWidthInches: 'full',
    defaultHeightInches: 18,
    minWidthInches: 48,
    minHeightInches: 12,
    defaultSillInches: 96,
  },
  {
    kind: 'dentil-cornice',
    name: 'Dentil Cornice',
    sizeSummary: `Full × 1'-0"`,
    defaultWidthInches: 'full',
    defaultHeightInches: 12,
    minWidthInches: 48,
    minHeightInches: 9,
    defaultSillInches: 108,
  },
  {
    kind: 'cove-cornice',
    name: 'Cove Cornice',
    sizeSummary: `Full × 1'-0"`,
    defaultWidthInches: 'full',
    defaultHeightInches: 12,
    minWidthInches: 48,
    minHeightInches: 9,
    defaultSillInches: 108,
  },

  { kind: 'wood-slat-slit-screen', name: 'Wood Slat Screen + Slit Windows', sizeSummary: `6'-0" × 10'-0"`, defaultWidthInches: 72, defaultHeightInches: 120, minWidthInches: 36, minHeightInches: 60, defaultSillInches: 0 },
  { kind: 'recessed-balcony-wood-soffit', name: 'Recessed Balcony + Wood Soffit', sizeSummary: `12'-0" × 10'-0"`, defaultWidthInches: 144, defaultHeightInches: 120, minWidthInches: 72, minHeightInches: 84, defaultSillInches: 0 },
  { kind: 'stone-gate-pillar-planter', name: 'Stone Gate Pillar + Planter', sizeSummary: `2'-0" × 6'-0"`, defaultWidthInches: 24, defaultHeightInches: 72, minWidthInches: 16, minHeightInches: 48, defaultSillInches: 0 },
  { kind: 'charcoal-grid-panel', name: 'Charcoal Panel Grid Cladding', sizeSummary: `8'-0" × 10'-0"`, defaultWidthInches: 96, defaultHeightInches: 120, minWidthInches: 36, minHeightInches: 48, defaultSillInches: 0 },
  { kind: 'frame-box-balcony', name: 'Cantilever Frame-Box Balcony', sizeSummary: `14'-0" × 10'-0"`, defaultWidthInches: 168, defaultHeightInches: 120, minWidthInches: 84, minHeightInches: 84, defaultSillInches: 0 },
  { kind: 'entrance-wood-sconce-panel', name: 'Entrance Wood Panel + Sconce', sizeSummary: `5'-0" × 10'-0"`, defaultWidthInches: 60, defaultHeightInches: 120, minWidthInches: 30, minHeightInches: 72, defaultSillInches: 0 },
  { kind: 'terrace-glass-planter-railing', name: 'Terrace Glass Railing + Planter', sizeSummary: `12'-0" × 3'-6"`, defaultWidthInches: 144, defaultHeightInches: 42, minWidthInches: 48, minHeightInches: 30, defaultSillInches: 0 },
  { kind: 'vertical-bar-compound-gate', name: 'Vertical-Bar Compound Gate', sizeSummary: `12'-0" × 6'-0"`, defaultWidthInches: 144, defaultHeightInches: 72, minWidthInches: 60, minHeightInches: 48, defaultSillInches: 0 },
  { kind: 'cantilever-soffit-slab', name: 'Cantilever Slab + Wood Soffit', sizeSummary: `Ref-9`, defaultWidthInches: 144, defaultHeightInches: 24, minWidthInches: 60, minHeightInches: 12, defaultSillInches: 108 },
  { kind: 'side-return-wall', name: 'Side Return Wall (Depth Plane)', sizeSummary: `Ref-9`, defaultWidthInches: 36, defaultHeightInches: 120, minWidthInches: 18, minHeightInches: 60, defaultSillInches: 0 },
  { kind: 'perforated-metal-screen', name: 'Perforated Metal Screen', sizeSummary: `Ref-9`, defaultWidthInches: 96, defaultHeightInches: 144, minWidthInches: 36, minHeightInches: 60, defaultSillInches: 0 },
  { kind: 'rounded-frame-balcony', name: 'Rounded Frame Balcony + Planter', sizeSummary: `Ref-9`, defaultWidthInches: 144, defaultHeightInches: 120, minWidthInches: 72, minHeightInches: 84, defaultSillInches: 0 },
  { kind: 'arched-soffit-balcony', name: 'Arched Soffit Balcony + Planter', sizeSummary: `Ref-9`, defaultWidthInches: 144, defaultHeightInches: 120, minWidthInches: 72, minHeightInches: 84, defaultSillInches: 0 },
  { kind: 'timber-louver-shutters', name: 'Timber Louver Shutters (Folding)', sizeSummary: `Ref-9`, defaultWidthInches: 96, defaultHeightInches: 84, minWidthInches: 48, minHeightInches: 48, defaultSillInches: 24 },
  { kind: 'geometric-laser-screen', name: 'Geometric Laser-Cut Screen', sizeSummary: `Ref-9`, defaultWidthInches: 96, defaultHeightInches: 96, minWidthInches: 36, minHeightInches: 36, defaultSillInches: 24 },
  { kind: 'car-silhouette', name: 'Car (Front, Scale)', sizeSummary: `Ref-9`, defaultWidthInches: 72, defaultHeightInches: 60, minWidthInches: 48, minHeightInches: 36, defaultSillInches: 0 },
  { kind: 'jharokha-balcony', name: 'Jharokha Projecting Balcony', sizeSummary: `3D Look`, defaultWidthInches: 96, defaultHeightInches: 96, minWidthInches: 48, minHeightInches: 48, defaultSillInches: 36 },
  { kind: 'deep-verandah-colonnade', name: 'Deep Verandah Colonnade', sizeSummary: `3D Look`, defaultWidthInches: 168, defaultHeightInches: 120, minWidthInches: 84, minHeightInches: 60, defaultSillInches: 0 },
  { kind: 'eggcrate-brise-soleil', name: 'Eggcrate Brise-Soleil Grid', sizeSummary: `3D Look`, defaultWidthInches: 96, defaultHeightInches: 120, minWidthInches: 48, minHeightInches: 60, defaultSillInches: 0 },
  { kind: 'angled-fin-array', name: 'Angled Fin Array', sizeSummary: `3D Look`, defaultWidthInches: 96, defaultHeightInches: 120, minWidthInches: 48, minHeightInches: 60, defaultSillInches: 0 },
  { kind: 'void-cube-frame', name: 'Void Cube Cut-Out Frame', sizeSummary: `3D Look`, defaultWidthInches: 96, defaultHeightInches: 96, minWidthInches: 48, minHeightInches: 48, defaultSillInches: 24 },
  { kind: 'offset-stacked-box', name: 'Offset Stacked Room Box', sizeSummary: `3D Look`, defaultWidthInches: 120, defaultHeightInches: 120, minWidthInches: 60, minHeightInches: 60, defaultSillInches: 0 },
  { kind: 'glass-penthouse-box', name: 'Glass Penthouse Box (Set-Back)', sizeSummary: `3D Look`, defaultWidthInches: 144, defaultHeightInches: 96, minWidthInches: 72, minHeightInches: 48, defaultSillInches: 0 },
  { kind: 'chhatri-pavilion', name: 'Chhatri Domed Pavilion', sizeSummary: `3D Look`, defaultWidthInches: 96, defaultHeightInches: 120, minWidthInches: 48, minHeightInches: 60, defaultSillInches: 0 },
  { kind: 'barrel-vault-roof', name: 'Barrel Vault Roof', sizeSummary: `3D Look`, defaultWidthInches: 144, defaultHeightInches: 60, minWidthInches: 72, minHeightInches: 30, defaultSillInches: 0 },
  { kind: 'dormer-window', name: 'Dormer Window', sizeSummary: `3D Look`, defaultWidthInches: 48, defaultHeightInches: 72, minWidthInches: 24, minHeightInches: 36, defaultSillInches: 36 },
  { kind: 'octagonal-turret', name: 'Octagonal Corner Turret', sizeSummary: `3D Look`, defaultWidthInches: 72, defaultHeightInches: 144, minWidthInches: 36, minHeightInches: 72, defaultSillInches: 0 },
  { kind: 'double-skin-brick-screen', name: 'Double-Skin Offset Brick Screen', sizeSummary: `3D Look`, defaultWidthInches: 96, defaultHeightInches: 120, minWidthInches: 48, minHeightInches: 60, defaultSillInches: 0 },
  { kind: 'mashrabiya-screen-box', name: 'Mashrabiya Screen Box', sizeSummary: `3D Look`, defaultWidthInches: 72, defaultHeightInches: 96, minWidthInches: 36, minHeightInches: 48, defaultSillInches: 24 },
  { kind: 'pooja-niche', name: 'Pooja Niche + Diya Shelf', sizeSummary: `3D Look`, defaultWidthInches: 36, defaultHeightInches: 60, minWidthInches: 18, minHeightInches: 30, defaultSillInches: 36 },
  { kind: 'tulsi-vrindavan', name: 'Tulsi Vrindavan Pedestal', sizeSummary: `3D Look`, defaultWidthInches: 30, defaultHeightInches: 48, minWidthInches: 18, minHeightInches: 24, defaultSillInches: 0 },
  { kind: 'otta-sitout-platform', name: 'Otta / Thinnai Sit-Out Platform', sizeSummary: `3D Look`, defaultWidthInches: 120, defaultHeightInches: 96, minWidthInches: 60, minHeightInches: 48, defaultSillInches: 0 },
  { kind: 'torana-gateway-arch', name: 'Torana Gateway Arch', sizeSummary: `3D Look`, defaultWidthInches: 120, defaultHeightInches: 120, minWidthInches: 60, minHeightInches: 60, defaultSillInches: 0 },
  { kind: 'paving-apron', name: 'Foreground Paving Apron', sizeSummary: `3D Look`, defaultWidthInches: 180, defaultHeightInches: 36, minWidthInches: 90, minHeightInches: 18, defaultSillInches: 0 },
  { kind: 'rangoli-threshold', name: 'Rangoli Threshold', sizeSummary: `3D Look`, defaultWidthInches: 72, defaultHeightInches: 24, minWidthInches: 36, minHeightInches: 12, defaultSillInches: 0 },
  { kind: 'overhanging-branch-frame', name: 'Overhanging Branch Frame', sizeSummary: `3D Look`, defaultWidthInches: 120, defaultHeightInches: 72, minWidthInches: 60, minHeightInches: 36, defaultSillInches: 96 },
  { kind: 'neighbour-silhouettes', name: 'Neighbour Context Silhouettes', sizeSummary: `3D Look`, defaultWidthInches: 180, defaultHeightInches: 120, minWidthInches: 90, minHeightInches: 60, defaultSillInches: 0 },
  { kind: 'dappled-tree-shadow', name: 'Dappled Tree-Shadow Overlay', sizeSummary: `3D Look`, defaultWidthInches: 120, defaultHeightInches: 120, minWidthInches: 60, minHeightInches: 60, defaultSillInches: 0 },
  { kind: 'scooter-silhouette', name: 'Scooter (Scale)', sizeSummary: `3D Look`, defaultWidthInches: 72, defaultHeightInches: 48, minWidthInches: 36, minHeightInches: 24, defaultSillInches: 0 },
  { kind: 'open-casement-shutter', name: 'Open Angled Casement Shutter', sizeSummary: `3D Look`, defaultWidthInches: 60, defaultHeightInches: 72, minWidthInches: 30, minHeightInches: 36, defaultSillInches: 36 },
  { kind: 'safety-grill-box', name: 'Projecting Safety-Grill Box', sizeSummary: `3D Look`, defaultWidthInches: 60, defaultHeightInches: 72, minWidthInches: 30, minHeightInches: 36, defaultSillInches: 36 },
  { kind: 'retractable-fabric-awning', name: 'Retractable Fabric Awning', sizeSummary: `3D Look`, defaultWidthInches: 96, defaultHeightInches: 48, minWidthInches: 48, minHeightInches: 24, defaultSillInches: 72 },
  { kind: 'shopfront-signboard', name: 'Shopfront + 3D Signboard', sizeSummary: `3D Look`, defaultWidthInches: 168, defaultHeightInches: 120, minWidthInches: 84, minHeightInches: 60, defaultSillInches: 0 },
  { kind: 'utility-louver-tower', name: 'Utility Duct Louver Tower', sizeSummary: `3D Look`, defaultWidthInches: 36, defaultHeightInches: 144, minWidthInches: 18, minHeightInches: 72, defaultSillInches: 0 },
  { kind: 'glass-lift-tower', name: 'Glass Lift Tower', sizeSummary: `3D Look`, defaultWidthInches: 60, defaultHeightInches: 144, minWidthInches: 30, minHeightInches: 72, defaultSillInches: 0 },
  { kind: 'window-seat-box', name: 'Projecting Window-Seat Box', sizeSummary: `3D Look`, defaultWidthInches: 96, defaultHeightInches: 72, minWidthInches: 48, minHeightInches: 36, defaultSillInches: 18 },
  { kind: 'scale-figure', name: 'Scale Figure (5 ft 8 in)', sizeSummary: `Ref-9`, defaultWidthInches: 18, defaultHeightInches: 68, minWidthInches: 12, minHeightInches: 48, defaultSillInches: 0 },
  { kind: 'staircase-interior-glazing', name: 'Staircase Interior Glazing', sizeSummary: `Hero`, defaultWidthInches: 84, defaultHeightInches: 192, minWidthInches: 42, minHeightInches: 96, defaultSillInches: 0 },
  { kind: 'timber-oculus-slat-screen', name: 'Timber Oculus Slat Screen', sizeSummary: `Hero`, defaultWidthInches: 72, defaultHeightInches: 96, minWidthInches: 36, minHeightInches: 48, defaultSillInches: 0 },
  { kind: 'angled-bifold-shutters', name: 'Angled Bi-Fold Shutters', sizeSummary: `Hero`, defaultWidthInches: 96, defaultHeightInches: 84, minWidthInches: 48, minHeightInches: 48, defaultSillInches: 36 },
  { kind: 'curved-rcc-c-frame', name: 'Curved RCC C-Frame', sizeSummary: `Hero`, defaultWidthInches: 144, defaultHeightInches: 108, minWidthInches: 60, minHeightInches: 60, defaultSillInches: 0 },
  { kind: 'interlocking-l-frame-band', name: 'Interlocking L-Frame Band', sizeSummary: `Hero`, defaultWidthInches: 132, defaultHeightInches: 216, minWidthInches: 60, minHeightInches: 96, defaultSillInches: 0 },
  { kind: 'arched-portal-compound-gate', name: 'Arched Portal Compound Gate', sizeSummary: `Hero`, defaultWidthInches: 144, defaultHeightInches: 96, minWidthInches: 72, minHeightInches: 72, defaultSillInches: 0 },
  { kind: 'cascading-balcony-planter', name: 'Cascading Balcony Planter', sizeSummary: `Hero`, defaultWidthInches: 96, defaultHeightInches: 36, minWidthInches: 36, minHeightInches: 24, defaultSillInches: 0 },
  { kind: 'pill-arch-stone-window', name: 'Pill-Arch Stone Window', sizeSummary: `Hero`, defaultWidthInches: 48, defaultHeightInches: 120, minWidthInches: 30, minHeightInches: 72, defaultSillInches: 0 },
  { kind: 'perspective-driveway-apron', name: 'Perspective Driveway & Car', sizeSummary: `Hero`, defaultWidthInches: 132, defaultHeightInches: 72, minWidthInches: 84, minHeightInches: 48, defaultSillInches: 0 },
  { kind: 'architectural-sheet-frame', name: 'Architectural Sheet Frame', sizeSummary: `Hero`, defaultWidthInches: 360, defaultHeightInches: 320, minWidthInches: 180, minHeightInches: 144, defaultSillInches: 0 },
  { kind: 'tpl-balcony-glass-rail', name: 'Template · Glass-Rail Balcony', sizeSummary: `Template`, defaultWidthInches: 144, defaultHeightInches: 120, minWidthInches: 72, minHeightInches: 84, defaultSillInches: 0 },
  { kind: 'tpl-balcony-ms-rail', name: 'Template · MS-Rail Balcony', sizeSummary: `Template`, defaultWidthInches: 144, defaultHeightInches: 120, minWidthInches: 72, minHeightInches: 84, defaultSillInches: 0 },
  { kind: 'tpl-balcony-recessed-niche', name: 'Template · Recessed Niche Balcony', sizeSummary: `Template`, defaultWidthInches: 144, defaultHeightInches: 120, minWidthInches: 72, minHeightInches: 84, defaultSillInches: 0 },
  { kind: 'tpl-balcony-planter', name: 'Template · Planter Balcony', sizeSummary: `Template`, defaultWidthInches: 144, defaultHeightInches: 120, minWidthInches: 72, minHeightInches: 84, defaultSillInches: 0 },
  { kind: 'tpl-balcony-pergola', name: 'Template · Pergola Balcony', sizeSummary: `Template`, defaultWidthInches: 144, defaultHeightInches: 126, minWidthInches: 72, minHeightInches: 84, defaultSillInches: 0 },
  { kind: 'tpl-balcony-curved', name: 'Template · Curved Balcony', sizeSummary: `Template`, defaultWidthInches: 150, defaultHeightInches: 120, minWidthInches: 72, minHeightInches: 84, defaultSillInches: 0 },
  { kind: 'tpl-balcony-double-height', name: 'Template · Double-Height Balcony', sizeSummary: `Template`, defaultWidthInches: 150, defaultHeightInches: 216, minWidthInches: 72, minHeightInches: 96, defaultSillInches: 0 },
  { kind: 'tpl-balcony-jaali-privacy', name: 'Template · Jaali Privacy Balcony', sizeSummary: `Template`, defaultWidthInches: 144, defaultHeightInches: 120, minWidthInches: 72, minHeightInches: 84, defaultSillInches: 0 },
  { kind: 'tpl-balcony-frame-box', name: 'Template · Frame-Box Balcony', sizeSummary: `Template`, defaultWidthInches: 156, defaultHeightInches: 120, minWidthInches: 72, minHeightInches: 84, defaultSillInches: 0 },
  { kind: 'tpl-balcony-terrace-swing', name: 'Template · Terrace Swing Balcony', sizeSummary: `Template`, defaultWidthInches: 156, defaultHeightInches: 126, minWidthInches: 72, minHeightInches: 84, defaultSillInches: 0 },
  { kind: 'x-beam-wall-washer', name: '4-Way X-Beam Wall Washer', sizeSummary: `1'-0" × 4'-0" beams`, defaultWidthInches: 36, defaultHeightInches: 48, minWidthInches: 12, minHeightInches: 12, defaultSillInches: 72 },
  { kind: 'voronoi-cnc-jali', name: 'Voronoi CNC Jali Screen', sizeSummary: `6'-0" × 8'-0"`, defaultWidthInches: 72, defaultHeightInches: 96, minWidthInches: 24, minHeightInches: 24, defaultSillInches: 0 },
  { kind: 'circle-cutout-pilaster', name: 'Circle-Cutout Pilaster', sizeSummary: `1'-6" × 10'-0"`, defaultWidthInches: 18, defaultHeightInches: 120, minWidthInches: 12, minHeightInches: 48, defaultSillInches: 0 },
  { kind: 'slotted-ladder-pier', name: 'Slotted Ladder Pier', sizeSummary: `1'-6" × 10'-0"`, defaultWidthInches: 18, defaultHeightInches: 120, minWidthInches: 12, minHeightInches: 48, defaultSillInches: 0 },
  { kind: 'niche-bar-parapet', name: '4-Square Niche + 3-Bar Parapet', sizeSummary: `10'-0" × 3'-6"`, defaultWidthInches: 120, defaultHeightInches: 42, minWidthInches: 48, minHeightInches: 24, defaultSillInches: 0 },
  { kind: 't-post-glass-rail', name: 'T-Post Dark-Glass Balcony Rail', sizeSummary: `10'-0" × 3'-6"`, defaultWidthInches: 120, defaultHeightInches: 42, minWidthInches: 48, minHeightInches: 24, defaultSillInches: 0 },
  { kind: 'scalloped-twin-arch-fascia', name: 'Scalloped Twin-Arch Fascia', sizeSummary: `10'-0" × 2'-0"`, defaultWidthInches: 120, defaultHeightInches: 24, minWidthInches: 48, minHeightInches: 12, defaultSillInches: 84 },
  { kind: 'checkered-ramp-steps', name: 'Checkered Car Ramp + Steps', sizeSummary: `10'-0" × 3'-0"`, defaultWidthInches: 120, defaultHeightInches: 36, minWidthInches: 60, minHeightInches: 12, defaultSillInches: 0 },
  { kind: 'tpl-balcony-navy-groove', name: 'Template · Navy Groove + Triple Bars', sizeSummary: `Template`, defaultWidthInches: 144, defaultHeightInches: 120, minWidthInches: 72, minHeightInches: 84, defaultSillInches: 0 },
  { kind: 'tpl-balcony-ochre-voronoi', name: 'Template · Ochre Gold + Voronoi Jali', sizeSummary: `Template`, defaultWidthInches: 144, defaultHeightInches: 120, minWidthInches: 72, minHeightInches: 84, defaultSillInches: 0 },
  { kind: 'tpl-balcony-twin-arch', name: 'Template · Twin-Arch Balcony', sizeSummary: `Template`, defaultWidthInches: 144, defaultHeightInches: 120, minWidthInches: 72, minHeightInches: 84, defaultSillInches: 0 },
  { kind: 'tpl-balcony-niche-bar', name: 'Template · 4-Square Niche Balcony', sizeSummary: `Template`, defaultWidthInches: 144, defaultHeightInches: 120, minWidthInches: 72, minHeightInches: 84, defaultSillInches: 0 },
  { kind: 'tpl-balcony-t-post-glass', name: 'Template · T-Post Glass Balcony', sizeSummary: `Template`, defaultWidthInches: 144, defaultHeightInches: 120, minWidthInches: 72, minHeightInches: 84, defaultSillInches: 0 },
  { kind: 'tpl-balcony-slotted-pier', name: 'Template · Slotted Pier Balcony', sizeSummary: `Template`, defaultWidthInches: 144, defaultHeightInches: 120, minWidthInches: 72, minHeightInches: 84, defaultSillInches: 0 },
] as const;

export type ElementCategoryId =
  | 'windows'
  | 'doors'
  | 'gates-compound'
  | 'balconies'
  | 'balcony-templates'
  | 'railings-parapet'
  | 'cladding-panels'
  | 'roof-terrace'
  | 'structural-projections'
  | 'extras'
  | 'depth-3d-look'
  | 'corner-slant';

export interface ElementCategoryDefinition {
  id: ElementCategoryId;
  label: string;
}

export const ELEMENT_CATEGORIES: readonly ElementCategoryDefinition[] = [
  { id: 'windows', label: 'Windows' },
  { id: 'doors', label: 'Doors' },
  { id: 'gates-compound', label: 'Gates & Compound' },
  { id: 'balconies', label: 'Balconies' },
  { id: 'balcony-templates', label: 'Balcony Templates' },
  { id: 'railings-parapet', label: 'Railings & Parapet' },
  { id: 'cladding-panels', label: 'Cladding & Panels' },
  { id: 'roof-terrace', label: 'Roof & Terrace' },
  { id: 'structural-projections', label: 'Structural & Projections' },
  { id: 'extras', label: 'Extras' },
  { id: 'depth-3d-look', label: '3D Look / Depth' },
  { id: 'corner-slant', label: 'Corner & Slant Plot' },
] as const;

export function getElementCategoryLabel(kind: ElementKind): string {
  const id = ELEMENT_CATEGORY_BY_KIND[kind];
  return ELEMENT_CATEGORIES.find((c) => c.id === id)?.label ?? 'Extras';
}

export const ELEMENT_CATEGORY_BY_KIND: Record<ElementKind, ElementCategoryId> = {
  // 1. Windows (29)
  window: 'windows',
  'toilet-vent': 'windows',
  'box-bay-window': 'windows',
  'corner-l-window': 'windows',
  'staircase-glazing': 'windows',
  'louvered-ventilator': 'windows',
  'triple-casement-window': 'windows',
  'four-track-sliding-window': 'windows',
  'arched-window': 'windows',
  'round-window': 'windows',
  'slit-window': 'windows',
  'french-window': 'windows',
  'stone-frame-window': 'windows',
  'grille-window': 'windows',
  'ventilator-block': 'windows',
  'awning-window': 'windows',
  'fixed-picture-window': 'windows',
  'casement-transom-window': 'windows',
  'ribbon-strip-window': 'windows',
  'projected-stone-sill-window': 'windows',
  'hopper-window': 'windows',
  'tilt-and-turn-window': 'windows',
  'oriel-window': 'windows',
  'clerestory-window': 'windows',
  'square-bay-window': 'windows',
  'corner-window-wrap': 'windows',
  'skylight-window': 'windows',
  'louvered-top-window': 'windows',
  'deep-reveal-window': 'windows',

  // 2. Doors (23)
  door: 'doors',
  'rolling-shutter': 'doors',
  'open-parking-bay': 'corner-slant',
  'balcony-back-window-wall': 'corner-slant',
  'royal-teak-door': 'doors',
  'double-foyer-entrance': 'doors',
  'balcony-glass-slider': 'doors',
  'glass-panel-door': 'doors',
  'french-door': 'doors',
  'door-with-sidelights': 'doors',
  'door-with-steps': 'doors',
  'sectional-garage-door': 'doors',
  'dutch-door': 'doors',
  'flush-grooved-door': 'doors',
  'steel-security-door': 'doors',
  'louvered-door': 'doors',
  'arched-top-door': 'doors',
  'pivot-door': 'doors',
  'bi-fold-door': 'doors',
  'pocket-sliding-door': 'doors',
  'six-panel-door': 'doors',
  'vision-slit-door': 'doors',
  'carved-teak-door': 'doors',
  'glass-pivot-door': 'doors',
  'arched-double-door': 'doors',

  // 3. Gates & Compound (24)
  'main-gate': 'gates-compound',
  'wicket-gate': 'gates-compound',
  'compound-wall': 'gates-compound',
  'gate-pillar': 'gates-compound',
  'gate-transom-grille': 'gates-compound',
  'ms-wood-sliding-gate': 'gates-compound',
  'royal-double-swing-gate': 'gates-compound',
  'pedestrian-wicket-gate': 'gates-compound',
  'compound-wall-panel': 'gates-compound',
  'gate-pillar-led-lamp': 'gates-compound',
  'bi-fold-gate': 'gates-compound',
  'sliding-gate': 'gates-compound',
  'double-swing-gate': 'gates-compound',
  'laser-cut-jaali-gate': 'gates-compound',
  'wooden-plank-gate': 'gates-compound',
  'corrugated-sheet-gate': 'gates-compound',
  'telescopic-sliding-gate': 'gates-compound',
  'arched-top-gate': 'gates-compound',
  'picket-gate': 'gates-compound',
  'mesh-gate': 'gates-compound',
  'cantilever-gate': 'gates-compound',
  'garden-gate': 'gates-compound',
  'ms-designer-gate': 'gates-compound',
  'wood-steel-combo-gate': 'gates-compound',

  // 4. Balconies (21)
  balcony: 'balconies',
  'cantilever-balcony': 'balconies',
  'juliet-balcony': 'balconies',
  'planter-edge-balcony': 'balconies',
  'corner-balcony': 'balconies',
  'pergola-top-balcony': 'balconies',
  'curved-balcony': 'balconies',
  'privacy-screen-balcony': 'balconies',
  'double-height-balcony': 'balconies',
  'bay-balcony': 'balconies',
  'ac-ledge-balcony': 'balconies',
  'recessed-balcony': 'balconies',
  'jaali-front-balcony': 'balconies',
  'terrace-balcony': 'balconies',
  'pergola-planter-balcony': 'balconies',
  'storage-box-balcony': 'balconies',
  'swing-balcony': 'balconies',
  'bar-counter-balcony': 'balconies',
  'french-door-balcony': 'balconies',
  'hanging-planter-balcony': 'balconies',
  'glass-corner-balcony': 'balconies',

  // 5. Railings & Parapet (19)
  'ms-vertical-railing': 'railings-parapet',
  'ms-horizontal-railing': 'railings-parapet',
  'cnc-jaali-rail': 'railings-parapet',
  'ss-pipe-railing': 'railings-parapet',
  'frameless-glass-railing': 'railings-parapet',
  'stone-baluster-railing': 'railings-parapet',
  'wooden-slat-railing': 'railings-parapet',
  'ms-square-tube-railing': 'railings-parapet',
  'wire-rope-railing': 'railings-parapet',
  'perforated-sheet-railing': 'railings-parapet',
  'diagonal-cross-railing': 'railings-parapet',
  'glass-handrail-railing': 'railings-parapet',
  'cast-iron-ornate-railing': 'railings-parapet',
  'wood-ms-hybrid-railing': 'railings-parapet',
  'glass-posts-railing': 'railings-parapet',
  'ms-flat-bar-railing': 'railings-parapet',
  'chain-link-railing': 'railings-parapet',
  'bamboo-railing': 'railings-parapet',
  'terracotta-jaali-railing': 'railings-parapet',

  // 6. Cladding & Panels (34)
  'cladding-panel': 'cladding-panels',
  'jaali-screen': 'cladding-panels',
  'decorative-panel': 'cladding-panels',
  'leaf-jaali-screen': 'cladding-panels',
  'hpl-wood-plank-wall': 'cladding-panels',
  'travertine-stone-panel': 'cladding-panels',
  'exposed-brick-panel': 'cladding-panels',
  'random-rubble-stone-panel': 'cladding-panels',
  'wpc-wood-panel': 'cladding-panels',
  'acp-panel': 'cladding-panels',
  'cement-texture-panel': 'cladding-panels',
  'vertical-groove-panel': 'cladding-panels',
  'horizontal-slat-panel': 'cladding-panels',
  'tile-cladding-panel': 'cladding-panels',
  'terracotta-panel': 'cladding-panels',
  'metal-mesh-panel': 'cladding-panels',
  'fluted-stone-panel': 'cladding-panels',
  'stacked-stone-panel': 'cladding-panels',
  'brick-jaali-panel': 'cladding-panels',
  'marble-panel': 'cladding-panels',
  'granite-panel': 'cladding-panels',
  'horizontal-groove': 'cladding-panels',
  'thin-lines': 'cladding-panels',
  'slim-strip': 'cladding-panels',
  'parallel-strips': 'cladding-panels',
  'slotted-accent-strip': 'cladding-panels',
  'sandstone-panel': 'cladding-panels',
  'kota-stone-panel': 'cladding-panels',
  'laminate-panel': 'cladding-panels',
  'concrete-board-panel': 'cladding-panels',
  'shingle-panel': 'cladding-panels',
  'sandstone-jaali-panel': 'cladding-panels',
  'diamond-jaali-panel': 'cladding-panels',
  'wood-plank-cladding': 'cladding-panels',

  // 7. Roof & Terrace (19)
  'staircase-mumty': 'roof-terrace',
  'overhead-water-tank': 'roof-terrace',
  'roof-pergola-canopy': 'roof-terrace',
  'staircase-mumty-room': 'roof-terrace',
  'overhead-water-tank-stand': 'roof-terrace',
  'sloped-tile-roof': 'roof-terrace',
  'lift-headroom': 'roof-terrace',
  skylight: 'roof-terrace',
  'solar-panel': 'roof-terrace',
  'gable-roof-section': 'roof-terrace',
  'hip-roof-section': 'roof-terrace',
  'roof-terrace-planter': 'roof-terrace',
  'solar-water-heater': 'roof-terrace',
  'roof-access-hatch': 'roof-terrace',
  chimney: 'roof-terrace',
  'roof-vent': 'roof-terrace',
  'terrace-shade-sail': 'roof-terrace',
  'roof-garden-bed': 'roof-terrace',
  'terrace-pergola-roof': 'roof-terrace',

  // 8. Structural & Projections (27)
  'horizontal-band': 'structural-projections',
  cornice: 'structural-projections',
  'vertical-fin': 'structural-projections',
  'decorative-rafters': 'structural-projections',
  pergola: 'structural-projections',
  'plinth-steps': 'structural-projections',
  'square-column': 'structural-projections',
  'round-column': 'structural-projections',
  arch: 'structural-projections',
  'drop-wall': 'structural-projections',
  'wall-base-mass': 'structural-projections',
  'c-channel-box-band': 'structural-projections',
  'cantilever-slab-leds': 'structural-projections',
  'vertical-ms-louver-fins': 'structural-projections',
  'sunshade-chajja': 'structural-projections',
  'beam-projection': 'structural-projections',
  pilaster: 'structural-projections',
  'column-capital': 'structural-projections',
  'plinth-band': 'structural-projections',
  'corner-pillar-groove': 'structural-projections',
  'cantilever-slab-projection': 'structural-projections',
  'drop-beam': 'structural-projections',
  'architrave-band': 'structural-projections',
  'stone-quoin-corner': 'structural-projections',
  'continuous-lintel-band': 'structural-projections',
  'corner-column-cladding': 'structural-projections',
  'stepped-parapet-band': 'structural-projections',

  // 9. Extras (22)
  'wall-light': 'extras',
  'up-down-light': 'extras',
  'concealed-light': 'extras',
  'balcony-ceiling-light': 'extras',
  'nameplate-plaque': 'extras',
  'planter-box': 'extras',
  'exhaust-fan': 'extras',
  'ac-outdoor-unit': 'extras',
  'cctv-camera': 'extras',
  'letter-box': 'extras',
  'rainwater-pipe': 'extras',
  'guard-room': 'extras',
  'car-porch': 'extras',
  'parking-shed': 'extras',
  'ac-grill-enclosure': 'extras',
  'electrical-meter-box': 'extras',
  'bicycle-stand': 'extras',
  'outdoor-bench': 'extras',
  'dustbin-enclosure': 'extras',
  'clothes-drying-stand': 'extras',
  'house-number-plaque': 'extras',
  'wall-mounted-planter': 'extras',
  'sloped-canopy-roof': 'roof-terrace',
  'corner-wrap-balcony': 'balconies',
  'stone-pillar-band': 'structural-projections',
  'hanging-planter': 'extras',
  'planter-bed': 'extras',
  'tropical-plant': 'extras',
  'lawn-strip': 'extras',
  'road-curb': 'extras',
  'landscape-tree': 'extras',
  'bollard-light': 'extras',
  'entrance-steps': 'extras',
  corbel: 'structural-projections',
  'corbel-row': 'structural-projections',
  'dentil-cornice': 'structural-projections',
  'cove-cornice': 'structural-projections',
  'wood-slat-slit-screen': 'cladding-panels',
  'recessed-balcony-wood-soffit': 'balconies',
  'stone-gate-pillar-planter': 'gates-compound',
  'charcoal-grid-panel': 'cladding-panels',
  'frame-box-balcony': 'balconies',
  'entrance-wood-sconce-panel': 'cladding-panels',
  'terrace-glass-planter-railing': 'railings-parapet',
  'vertical-bar-compound-gate': 'gates-compound',
  'external-staircase': 'structural-projections',
  'curtain-interior': 'extras',
  'neem-tree': 'extras',
  'palm-tree': 'extras',
  bougainvillea: 'extras',
  'cantilever-soffit-slab': 'structural-projections',
  'side-return-wall': 'structural-projections',
  'perforated-metal-screen': 'cladding-panels',
  'rounded-frame-balcony': 'balconies',
  'arched-soffit-balcony': 'balconies',
  'timber-louver-shutters': 'cladding-panels',
  'geometric-laser-screen': 'cladding-panels',
  'car-silhouette': 'extras',
  'scale-figure': 'extras',
  'shrub-plant': 'extras',
  'jharokha-balcony': 'depth-3d-look',
  'deep-verandah-colonnade': 'depth-3d-look',
  'eggcrate-brise-soleil': 'depth-3d-look',
  'angled-fin-array': 'depth-3d-look',
  'void-cube-frame': 'depth-3d-look',
  'offset-stacked-box': 'depth-3d-look',
  'glass-penthouse-box': 'depth-3d-look',
  'chhatri-pavilion': 'depth-3d-look',
  'barrel-vault-roof': 'depth-3d-look',
  'dormer-window': 'depth-3d-look',
  'octagonal-turret': 'depth-3d-look',
  'double-skin-brick-screen': 'depth-3d-look',
  'mashrabiya-screen-box': 'depth-3d-look',
  'pooja-niche': 'depth-3d-look',
  'tulsi-vrindavan': 'depth-3d-look',
  'otta-sitout-platform': 'depth-3d-look',
  'torana-gateway-arch': 'depth-3d-look',
  'paving-apron': 'depth-3d-look',
  'rangoli-threshold': 'depth-3d-look',
  'overhanging-branch-frame': 'depth-3d-look',
  'neighbour-silhouettes': 'depth-3d-look',
  'dappled-tree-shadow': 'depth-3d-look',
  'scooter-silhouette': 'depth-3d-look',
  'open-casement-shutter': 'depth-3d-look',
  'safety-grill-box': 'depth-3d-look',
  'retractable-fabric-awning': 'depth-3d-look',
  'shopfront-signboard': 'depth-3d-look',
  'utility-louver-tower': 'depth-3d-look',
  'glass-lift-tower': 'depth-3d-look',
  'window-seat-box': 'depth-3d-look',
  'staircase-interior-glazing': 'windows',
  'timber-oculus-slat-screen': 'cladding-panels',
  'angled-bifold-shutters': 'cladding-panels',
  'curved-rcc-c-frame': 'structural-projections',
  'interlocking-l-frame-band': 'structural-projections',
  'arched-portal-compound-gate': 'gates-compound',
  'cascading-balcony-planter': 'extras',
  'pill-arch-stone-window': 'windows',
  'perspective-driveway-apron': 'extras',
  'architectural-sheet-frame': 'extras',
  'tpl-balcony-glass-rail': 'balcony-templates',
  'tpl-balcony-ms-rail': 'balcony-templates',
  'tpl-balcony-recessed-niche': 'balcony-templates',
  'tpl-balcony-planter': 'balcony-templates',
  'tpl-balcony-pergola': 'balcony-templates',
  'tpl-balcony-curved': 'balcony-templates',
  'tpl-balcony-double-height': 'balcony-templates',
  'tpl-balcony-jaali-privacy': 'balcony-templates',
  'tpl-balcony-frame-box': 'balcony-templates',
  'tpl-balcony-terrace-swing': 'balcony-templates',
  'x-beam-wall-washer': 'extras',
  'voronoi-cnc-jali': 'cladding-panels',
  'circle-cutout-pilaster': 'structural-projections',
  'slotted-ladder-pier': 'structural-projections',
  'niche-bar-parapet': 'railings-parapet',
  't-post-glass-rail': 'railings-parapet',
  'scalloped-twin-arch-fascia': 'structural-projections',
  'checkered-ramp-steps': 'gates-compound',
  'tpl-balcony-navy-groove': 'balcony-templates',
  'tpl-balcony-ochre-voronoi': 'balcony-templates',
  'tpl-balcony-twin-arch': 'balcony-templates',
  'tpl-balcony-niche-bar': 'balcony-templates',
  'tpl-balcony-t-post-glass': 'balcony-templates',
  'tpl-balcony-slotted-pier': 'balcony-templates',
};

export interface ElementLibraryCategoryGroup {
  id: ElementCategoryId;
  label: string;
  items: readonly ElementDefinition[];
}

export const ELEMENT_LIBRARY_BY_CATEGORY: readonly ElementLibraryCategoryGroup[] =
  ELEMENT_CATEGORIES.map((category) => ({
    id: category.id,
    label: category.label,
    items: ELEMENT_LIBRARY.filter(
      (item) => ELEMENT_CATEGORY_BY_KIND[item.kind] === category.id
    ),
  }));

export function getElementDefinition(kind: ElementKind): ElementDefinition {
  const def = ELEMENT_LIBRARY.find((item) => item.kind === kind);
  if (!def) {
    throw new Error(`Unknown element kind: ${kind}`);
  }
  return def;
}

export function snapInches(value: number, snapEnabled: boolean): number {
  if (snapEnabled) {
    return Math.round(value / SNAP_GRID_INCHES) * SNAP_GRID_INCHES;
  }
  return Math.round(value);
}

/** Extra vertical headroom above the parapet for roof structures (mumty + overhead water tank) */
export const ROOF_HEADROOM_ABOVE_PARAPET_INCHES = 156; // 13'-0" above parapet top

export function isRoofElementKind(kind: ElementKind): boolean {
  return (
    kind === 'staircase-mumty' ||
    kind === 'overhead-water-tank' ||
    kind === 'roof-pergola-canopy' ||
    kind === 'staircase-mumty-room' ||
    kind === 'overhead-water-tank-stand' ||
    kind === 'sloped-tile-roof' ||
    kind === 'lift-headroom' ||
    kind === 'skylight' ||
    kind === 'solar-panel' ||
    kind === 'gable-roof-section' ||
    kind === 'hip-roof-section' ||
    kind === 'roof-terrace-planter' ||
    kind === 'solar-water-heater' ||
    kind === 'roof-access-hatch' ||
    kind === 'chimney' ||
    kind === 'roof-vent' ||
    kind === 'terrace-shade-sail' ||
    kind === 'roof-garden-bed' ||
    kind === 'terrace-pergola-roof' ||
    kind === 'sloped-canopy-roof'
  );
}

/**
 * Elements belonging to the front compound-wall zone along the ground boundary
 * (drawn in front of the building at +0'-0" GL).
 */
export function isCompoundElementKind(kind: ElementKind): boolean {
  return (
    kind === 'compound-wall' ||
    kind === 'main-gate' ||
    kind === 'wicket-gate' ||
    kind === 'gate-pillar' ||
    kind === 'ms-wood-sliding-gate' ||
    kind === 'royal-double-swing-gate' ||
    kind === 'pedestrian-wicket-gate' ||
    kind === 'compound-wall-panel' ||
    kind === 'gate-pillar-led-lamp' ||
    kind === 'bi-fold-gate' ||
    kind === 'sliding-gate' ||
    kind === 'double-swing-gate' ||
    kind === 'laser-cut-jaali-gate' ||
    kind === 'wooden-plank-gate' ||
    kind === 'corrugated-sheet-gate' ||
    kind === 'telescopic-sliding-gate' ||
    kind === 'arched-top-gate' ||
    kind === 'picket-gate' ||
    kind === 'mesh-gate' ||
    kind === 'cantilever-gate' ||
    kind === 'garden-gate' ||
    kind === 'ms-designer-gate' ||
    kind === 'wood-steel-combo-gate' ||
    kind === 'stone-gate-pillar-planter' ||
    kind === 'vertical-bar-compound-gate'
  );
}

/**
 * Solid architectural element surfaces that cleanly accept a flat 2D material
 * texture pattern overlay (brick, stone, travertine, marble, granite, wood, HPL,
 * slate, sandstone, kota stone, cement, fluted, glass) without obscuring
 * detailed window/door/jaali/gate linework.
 */
export function supportsMaterialTextureOverlay(kind: ElementKind): boolean {
  return (
    kind === 'compound-wall' ||
    kind === 'compound-wall-panel' ||
    kind === 'gate-pillar' ||
    kind === 'gate-pillar-led-lamp' ||
    kind === 'wall-base-mass' ||
    kind === 'cladding-panel' ||
    kind === 'square-column' ||
    kind === 'round-column' ||
    kind === 'horizontal-band' ||
    kind === 'cornice' ||
    kind === 'vertical-fin' ||
    kind === 'slim-strip' ||
    kind === 'parallel-strips' ||
    kind === 'drop-wall' ||
    kind === 'decorative-panel' ||
    kind === 'planter-box' ||
    kind === 'staircase-mumty' ||
    kind === 'staircase-mumty-room' ||
    kind === 'lift-headroom' ||
    kind === 'plinth-steps' ||
    kind === 'slotted-accent-strip' ||
    kind === 'nameplate-plaque' ||
    kind === 'sunshade-chajja' ||
    kind === 'beam-projection' ||
    kind === 'pilaster' ||
    kind === 'column-capital' ||
    kind === 'plinth-band' ||
    kind === 'corner-pillar-groove' ||
    kind === 'cantilever-slab-projection' ||
    kind === 'drop-beam' ||
    kind === 'architrave-band' ||
    kind === 'stone-quoin-corner' ||
    kind === 'continuous-lintel-band' ||
    kind === 'sandstone-jaali-panel' ||
    kind === 'wood-plank-cladding' ||
    kind === 'corner-column-cladding' ||
    kind === 'stepped-parapet-band' ||
    kind === 'house-number-plaque' ||
    kind === 'corbel' ||
    kind === 'corbel-row' ||
    kind === 'dentil-cornice' ||
    kind === 'cove-cornice' ||
    kind === 'stone-pillar-band'
  );
}

export function getMaxElevationTopInches(
  model: ElevationModel,
  kind?: ElementKind
): number {
  if (kind && isRoofElementKind(kind)) {
    return model.parapetTopInches + ROOF_HEADROOM_ABOVE_PARAPET_INCHES;
  }
  return model.totalHeightInches;
}

/**
 * Clamps an element's position so it remains inside the building elevation bounds
 * (including roof headroom for rooftop elements such as staircase mumty and water tank).
 */
export function clampElementPosition(
  xInches: number,
  yInches: number,
  widthInches: number,
  heightInches: number,
  model: ElevationModel,
  kind?: ElementKind
): { xInches: number; yInches: number } {
  // Canvas-max (v17.6): landscape / extras / compound pieces (trees,
  // plants, car, figure, lights, steps) may sit OUTSIDE the building
  // area, up to 12 ft either side, on the big canvas. Building elements
  // stay inside the plot.
  const cat = kind ? ELEMENT_CATEGORY_BY_KIND[kind] : undefined;
  const outside =
    cat === 'extras' || cat === 'gates-compound' ||
    /tree|plant|shrub|bougainvillea|lawn|car-silhouette|scale-figure|planter|steps|bollard/.test(String(kind ?? ''));
  const minX = outside ? -144 : 0;
  const maxX = outside
    ? model.plotWidthInches + 144 - widthInches
    : Math.max(0, model.plotWidthInches - widthInches);
  const maxTop = getMaxElevationTopInches(model, kind);
  const maxY = Math.max(0, maxTop - heightInches);
  return {
    xInches: Math.min(maxX, Math.max(minX, xInches)),
    yInches: Math.min(maxY, Math.max(0, yInches)),
  };
}

/**
 * Computes the architectural landing geometry when dragging an element from the library
 * onto a drop point (dropXInches, dropYInches) on the elevation canvas.
 */

/** Boss-grammar defaults (v17.75): primary / secondary / accent per part. */
export const BOSS_GRAMMAR_DEFAULT_COLORS: Partial<Record<ElementKind,{color:string;secondaryColor:string;accentColor:string}>> = {
  'x-beam-wall-washer': { color:'#2B2620', secondaryColor:'#FFD98A', accentColor:'#FFF3D6' },
  'voronoi-cnc-jali': { color:'#F4EFE4', secondaryColor:'#2B2620', accentColor:'#B5895E' },
  'circle-cutout-pilaster': { color:'#F4EFE4', secondaryColor:'#8A7A68', accentColor:'#B5895E' },
  'slotted-ladder-pier': { color:'#F4EFE4', secondaryColor:'#2B2620', accentColor:'#B5895E' },
  'niche-bar-parapet': { color:'#F4EFE4', secondaryColor:'#2B2620', accentColor:'#B5895E' },
  't-post-glass-rail': { color:'#F4EFE4', secondaryColor:'#24333F', accentColor:'#2B2620' },
  'scalloped-twin-arch-fascia': { color:'#F4EFE4', secondaryColor:'#8A5A38', accentColor:'#FFD98A' },
  'checkered-ramp-steps': { color:'#F4EFE4', secondaryColor:'#2B2620', accentColor:'#B5895E' },
  'tpl-balcony-navy-groove': { color:'#16233F', secondaryColor:'#F4EFE4', accentColor:'#B5895E' },
  'tpl-balcony-ochre-voronoi': { color:'#C9973F', secondaryColor:'#F4EFE4', accentColor:'#8A5A38' },
  'tpl-balcony-twin-arch': { color:'#F4EFE4', secondaryColor:'#8A5A38', accentColor:'#FFD98A' },
  'tpl-balcony-niche-bar': { color:'#F4EFE4', secondaryColor:'#2B2620', accentColor:'#B5895E' },
  'tpl-balcony-t-post-glass': { color:'#F4EFE4', secondaryColor:'#24333F', accentColor:'#2B2620' },
  'tpl-balcony-slotted-pier': { color:'#F4EFE4', secondaryColor:'#2B2620', accentColor:'#B5895E' },
};

export function computeDropPlacement(
  kind: ElementKind,
  dropXInches: number,
  dropYInches: number,
  model: ElevationModel,
  snapEnabled: boolean
): Omit<FacadeElement, 'id'> {
  const def = getElementDefinition(kind);

  const rawWidth =
    def.defaultWidthInches === 'full'
      ? model.plotWidthInches
      : Math.min(def.defaultWidthInches, model.plotWidthInches);
  const widthInches = Math.max(
    Math.min(def.minWidthInches, model.plotWidthInches),
    Math.round(rawWidth)
  );
  const maxTopInches = getMaxElevationTopInches(model, kind);
  const heightInches = Math.min(def.defaultHeightInches, maxTopInches);

  // Full-width architectural strips span from x = 0 across the full plot width
  let xInches =
    def.defaultWidthInches === 'full'
      ? 0
      : snapInches(dropXInches - widthInches / 2, snapEnabled);

  let yInches: number;

  if (isRoofElementKind(kind)) {
    // Roof structures land flush on top of the parapet roofline when dropped in the roof zone,
    // or at cursor height if placed higher (e.g. overhead tank stacked atop a staircase mumty)
    if (dropYInches >= model.parapetTopInches + 36) {
      yInches = snapInches(dropYInches - heightInches / 2, snapEnabled);
    } else if (dropYInches >= model.terraceLevelInches - 24) {
      yInches = model.parapetTopInches;
    } else {
      yInches = snapInches(dropYInches - heightInches / 2, snapEnabled);
    }
  } else if (kind === 'cornice') {
    // Decorative moulding strip directly under the parapet wall
    yInches = Math.max(0, model.terraceLevelInches - heightInches);
  } else if (
    kind === 'horizontal-band' ||
    kind === 'cantilever-slab-leds' ||
    kind === 'cantilever-slab-projection'
  ) {
    // Snap cleanly to the nearest slab band if within 30", otherwise place at cursor Y
    let nearestSlabY: number | null = null;
    let bestDist = Infinity;
    for (const floor of model.floors) {
      const dist = Math.abs(
        dropYInches - (floor.ceilingLevelInches + floor.slabThicknessInches / 2)
      );
      if (dist < bestDist) {
        bestDist = dist;
        nearestSlabY = floor.slabTopInches - heightInches;
      }
    }
    if (nearestSlabY !== null && bestDist <= 30) {
      yInches = nearestSlabY;
    } else {
      yInches = snapInches(dropYInches - heightInches / 2, snapEnabled);
    }
  } else if (
    kind === 'drop-wall' ||
    kind === 'gate-transom-grille' ||
    kind === 'beam-projection' ||
    kind === 'drop-beam'
  ) {
    // Hang top edge cleanly flush beneath the nearest floor slab underside if dropped within 30"
    let nearestUnderSlabY: number | null = null;
    let bestDist = Infinity;
    for (const floor of model.floors) {
      const dist = Math.abs(dropYInches - floor.ceilingLevelInches);
      if (dist < bestDist) {
        bestDist = dist;
        nearestUnderSlabY = floor.ceilingLevelInches - heightInches;
      }
    }
    if (nearestUnderSlabY !== null && bestDist <= 30) {
      yInches = nearestUnderSlabY;
    } else {
      yInches = snapInches(dropYInches - heightInches / 2, snapEnabled);
    }
  } else if (kind === 'continuous-lintel-band') {
    // Snap cleanly to nearest floor's lintel height (7'-0" above FFL) if dropped within 24"
    let nearestLintelY: number | null = null;
    let bestDist = Infinity;
    for (const floor of model.floors) {
      const lintelY = floor.floorLevelInches + 84;
      const dist = Math.abs(dropYInches - lintelY);
      if (dist < bestDist) {
        bestDist = dist;
        nearestLintelY = lintelY;
      }
    }
    if (nearestLintelY !== null && bestDist <= 24) {
      yInches = nearestLintelY;
    } else {
      yInches = snapInches(dropYInches - heightInches / 2, snapEnabled);
    }
  } else if (
    isCompoundElementKind(kind) ||
    kind === 'plinth-steps' ||
    kind === 'plinth-band' ||
    kind === 'guard-room' ||
    kind === 'car-porch' ||
    kind === 'parking-shed' ||
    kind === 'bicycle-stand' ||
    kind === 'outdoor-bench' ||
    kind === 'dustbin-enclosure' ||
    kind === 'planter-bed' ||
    kind === 'tropical-plant' ||
    kind === 'lawn-strip' ||
    kind === 'road-curb' ||
    kind === 'landscape-tree' ||
    kind === 'bollard-light' ||
    kind === 'entrance-steps' ||
    kind === 'checkered-ramp-steps'
  ) {
    // Ground-zone elements land flush on Ground Level (+0'-0" GL) when dropped in the ground/compound zone
    if (dropYInches <= model.plinthTopInches + 84) {
      yInches = 0;
    } else {
      yInches = snapInches(dropYInches - heightInches / 2, snapEnabled);
    }
  } else if (
    kind === 'horizontal-groove' ||
    kind === 'thin-lines' ||
    kind === 'decorative-rafters' ||
    kind === 'concealed-light' ||
    kind === 'wall-light' ||
    kind === 'up-down-light' ||
    kind === 'balcony-ceiling-light' ||
    kind === 'nameplate-plaque' ||
    kind === 'ac-outdoor-unit' ||
    kind === 'curtain-interior' ||
    kind === 'ac-grill-enclosure' ||
    kind === 'electrical-meter-box' ||
    kind === 'cctv-camera' ||
    kind === 'letter-box' ||
    kind === 'sunshade-chajja' ||
    kind === 'column-capital' ||
    kind === 'architrave-band' ||
    kind === 'corbel' ||
    kind === 'corbel-row' ||
    kind === 'dentil-cornice' ||
    kind === 'cove-cornice' ||
    kind === 'x-beam-wall-washer' ||
    kind === 'scalloped-twin-arch-fascia'
  ) {
    // Full-width strips/rafters/LEDs, wall fixtures, sunshades, capitals, and plaques drop directly at the targeted height
    yInches = snapInches(dropYInches - heightInches / 2, snapEnabled);
  } else {
    // Floor-anchored architectural elements snap to their standard sill height on the targeted floor
    const targetFloor = findFloorAtY(model, dropYInches);
    yInches = targetFloor.floorLevelInches + def.defaultSillInches;
  }

  const clamped = clampElementPosition(
    xInches,
    yInches,
    widthInches,
    heightInches,
    model,
    kind
  );
  xInches = clamped.xInches;
  yInches = clamped.yInches;

  const defaultStyle = getDefaultStyleForKind(kind);
  const initialColor =
    kind === 'curtain-interior'
      ? '#A9714B'
      : kind === 'deep-reveal-window'
        ? '#3B3F44'
        : kind === 'diamond-jaali-panel'
      ? '#A9764F'
      : kind === 'nameplate-plaque'
      ? '#1E293B'
      : kind === 'royal-teak-door' ||
          kind === 'roof-pergola-canopy' ||
          kind === 'ms-wood-sliding-gate' ||
          kind === 'door-with-sidelights' ||
          kind === 'door-with-steps' ||
          kind === 'wooden-slat-railing' ||
          kind === 'wpc-wood-panel' ||
          kind === 'dutch-door' ||
          kind === 'louvered-door' ||
          kind === 'wooden-plank-gate' ||
          kind === 'bi-fold-door' ||
          kind === 'six-panel-door' ||
          kind === 'garden-gate' ||
          kind === 'wood-ms-hybrid-railing' ||
          kind === 'outdoor-bench'
        ? '#9C6639'
        : kind === 'hpl-wood-plank-wall' ||
            kind === 'flush-grooved-door' ||
            kind === 'pocket-sliding-door' ||
            kind === 'vision-slit-door' ||
            kind === 'laminate-panel'
          ? '#875432'
          : kind === 'double-foyer-entrance' ||
              kind === 'arched-top-door' ||
              kind === 'pivot-door'
            ? '#5E3E29'
            : kind === 'sandstone-panel'
              ? '#C9A479'
              : kind === 'kota-stone-panel'
                ? '#7A8B7E'
                : kind === 'concrete-board-panel'
                  ? '#B7BDC2'
                  : kind === 'shingle-panel'
                    ? '#7C6A5B'
                    : kind === 'travertine-stone-panel'
                      ? '#DDD1BC'
              : kind === 'stone-frame-window' ||
                  kind === 'stone-baluster-railing' ||
                  kind === 'projected-stone-sill-window' ||
                  kind === 'fluted-stone-panel' ||
                  kind === 'corner-pillar-groove' ||
                  kind === 'stone-quoin-corner'
                ? '#CBBFA9'
                : kind === 'random-rubble-stone-panel'
                  ? '#8D949B'
                  : kind === 'stacked-stone-panel'
                    ? '#687584'
                    : kind === 'exposed-brick-panel' || kind === 'chimney'
                      ? '#A8543C'
                      : kind === 'brick-jaali-panel'
                        ? '#9E3B33'
                        : kind === 'marble-panel'
                          ? '#F3F5F7'
                          : kind === 'granite-panel' ||
                              kind === 'cast-iron-ornate-railing'
                            ? '#262A30'
                            : kind === 'terracotta-panel' ||
                                kind === 'sloped-tile-roof' ||
                                kind === 'gable-roof-section' ||
                                kind === 'hip-roof-section'
                              ? '#B55D45'
                      : kind === 'tile-cladding-panel' ||
                          kind === 'ventilator-block' ||
                          kind === 'column-capital' ||
                          kind === 'architrave-band'
                        ? '#DCCEB8'
                        : kind === 'terrace-shade-sail'
                          ? '#E5D9C3'
                          : kind === 'wall-base-mass' ||
                              kind === 'vertical-groove-panel' ||
                              kind === 'lift-headroom' ||
                              kind === 'sunshade-chajja' ||
                              kind === 'roof-terrace-planter' ||
                              kind === 'beam-projection' ||
                              kind === 'pilaster' ||
                              kind === 'picket-gate' ||
                              kind === 'guard-room' ||
                              kind === 'car-porch' ||
                              kind === 'cantilever-slab-projection' ||
                              kind === 'continuous-lintel-band'
                            ? '#F4EFE4'
                            : kind === 'c-channel-box-band' ||
                                kind === 'cement-texture-panel' ||
                                kind === 'roof-access-hatch' ||
                                kind === 'plinth-band' ||
                                kind === 'electrical-meter-box' ||
                                kind === 'drop-beam'
                              ? '#A6ABB0'
                              : kind === 'acp-panel'
                                ? '#B0B8C2'
                                : kind === 'ss-pipe-railing' ||
                                    kind === 'wire-rope-railing' ||
                                    kind === 'glass-handrail-railing' ||
                                    kind === 'glass-posts-railing' ||
                                    kind === 'roof-vent' ||
                                    kind === 'clothes-drying-stand'
                                  ? '#C2CAD2'
                                : kind === 'solar-panel' ||
                                    kind === 'solar-water-heater'
                                  ? '#223855'
                                  : kind === 'balcony-glass-slider' ||
                                      kind === 'ms-vertical-railing' ||
                                      kind === 'ms-horizontal-railing' ||
                                      kind === 'cnc-jaali-rail' ||
                                      kind === 'royal-double-swing-gate' ||
                                      kind === 'pedestrian-wicket-gate' ||
                                      kind === 'bi-fold-gate' ||
                                      kind === 'sliding-gate' ||
                                      kind === 'double-swing-gate' ||
                                      kind === 'vertical-ms-louver-fins' ||
                                      kind === 'metal-mesh-panel' ||
                                      kind === 'letter-box' ||
                                      kind === 'skylight' ||
                                      kind === 'steel-security-door' ||
                                      kind === 'laser-cut-jaali-gate' ||
                                      kind === 'telescopic-sliding-gate' ||
                                      kind === 'arched-top-gate' ||
                                      kind === 'ms-square-tube-railing' ||
                                      kind === 'diagonal-cross-railing' ||
                                      kind === 'cantilever-gate' ||
                                      kind === 'ms-flat-bar-railing' ||
                                      kind === 'ac-grill-enclosure' ||
                                      kind === 'bicycle-stand'
                                    ? '#3A3F47'
                                    : kind === 'horizontal-slat-panel' ||
                                        kind === 'corrugated-sheet-gate' ||
                                        kind === 'perforated-sheet-railing' ||
                                        kind === 'mesh-gate' ||
                                        kind === 'chain-link-railing' ||
                                        kind === 'parking-shed' ||
                                        kind === 'dustbin-enclosure'
                                      ? '#4E5560'
                                      : DEFAULT_ELEMENT_COLOR;
  const initialMaterialFinish: MaterialSwatchId | undefined =
    kind === 'royal-teak-door' ||
    kind === 'roof-pergola-canopy' ||
    kind === 'ms-wood-sliding-gate' ||
    kind === 'door-with-sidelights' ||
    kind === 'door-with-steps' ||
    kind === 'wooden-slat-railing' ||
    kind === 'wpc-wood-panel' ||
    kind === 'dutch-door' ||
    kind === 'louvered-door' ||
    kind === 'wooden-plank-gate' ||
    kind === 'bi-fold-door' ||
    kind === 'six-panel-door' ||
    kind === 'garden-gate' ||
    kind === 'wood-ms-hybrid-railing' ||
    kind === 'outdoor-bench'
      ? 'wood-teak'
      : kind === 'hpl-wood-plank-wall' ||
          kind === 'flush-grooved-door' ||
          kind === 'pocket-sliding-door' ||
          kind === 'vision-slit-door' ||
          kind === 'laminate-panel'
        ? 'hpl-wood'
        : kind === 'double-foyer-entrance' ||
            kind === 'arched-top-door' ||
            kind === 'pivot-door'
          ? 'wood-walnut'
          : kind === 'sandstone-panel'
            ? 'sandstone'
            : kind === 'kota-stone-panel'
              ? 'kota-stone'
              : kind === 'travertine-stone-panel'
                ? 'travertine'
            : kind === 'stone-frame-window' ||
                kind === 'stone-baluster-railing' ||
                kind === 'projected-stone-sill-window' ||
                kind === 'fluted-stone-panel' ||
                kind === 'corner-pillar-groove' ||
                kind === 'stone-quoin-corner'
              ? 'stone-cladding-beige'
              : kind === 'random-rubble-stone-panel'
                ? 'stone-cladding-grey'
                : kind === 'stacked-stone-panel'
                  ? 'slate-grey'
                  : kind === 'exposed-brick-panel' || kind === 'chimney'
                    ? 'exposed-brick'
                    : kind === 'brick-jaali-panel'
                      ? 'brick-red'
                      : kind === 'marble-panel'
                        ? 'marble-white'
                        : kind === 'granite-panel' ||
                            kind === 'cast-iron-ornate-railing'
                          ? 'granite-black'
                          : kind === 'terracotta-panel' ||
                              kind === 'sloped-tile-roof' ||
                              kind === 'gable-roof-section' ||
                              kind === 'hip-roof-section'
                            ? 'terracotta'
                    : kind === 'tile-cladding-panel' ||
                        kind === 'ventilator-block' ||
                        kind === 'column-capital' ||
                        kind === 'architrave-band'
                      ? 'beige'
                      : kind === 'wall-base-mass' ||
                          kind === 'vertical-groove-panel' ||
                          kind === 'lift-headroom' ||
                          kind === 'sunshade-chajja' ||
                          kind === 'roof-terrace-planter' ||
                          kind === 'beam-projection' ||
                          kind === 'pilaster' ||
                          kind === 'picket-gate' ||
                          kind === 'guard-room' ||
                          kind === 'car-porch' ||
                          kind === 'cantilever-slab-projection' ||
                          kind === 'continuous-lintel-band'
                        ? 'cream'
                        : kind === 'c-channel-box-band' ||
                            kind === 'cement-texture-panel' ||
                            kind === 'roof-access-hatch' ||
                            kind === 'plinth-band' ||
                            kind === 'electrical-meter-box' ||
                            kind === 'drop-beam'
                          ? 'cement-grey'
                          : kind === 'balcony-glass-slider' ||
                              kind === 'ms-vertical-railing' ||
                              kind === 'ms-horizontal-railing' ||
                              kind === 'cnc-jaali-rail' ||
                              kind === 'royal-double-swing-gate' ||
                              kind === 'pedestrian-wicket-gate' ||
                              kind === 'bi-fold-gate' ||
                              kind === 'sliding-gate' ||
                              kind === 'double-swing-gate' ||
                              kind === 'vertical-ms-louver-fins' ||
                              kind === 'metal-mesh-panel' ||
                              kind === 'letter-box' ||
                              kind === 'skylight' ||
                              kind === 'steel-security-door' ||
                              kind === 'laser-cut-jaali-gate' ||
                              kind === 'telescopic-sliding-gate' ||
                              kind === 'arched-top-gate' ||
                              kind === 'ms-square-tube-railing' ||
                              kind === 'diagonal-cross-railing' ||
                              kind === 'cantilever-gate' ||
                              kind === 'ms-flat-bar-railing' ||
                              kind === 'ac-grill-enclosure' ||
                              kind === 'bicycle-stand'
                            ? 'charcoal'
                            : kind === 'horizontal-slat-panel' ||
                                kind === 'corrugated-sheet-gate' ||
                                kind === 'perforated-sheet-railing' ||
                                kind === 'mesh-gate' ||
                                kind === 'chain-link-railing' ||
                                kind === 'parking-shed' ||
                                kind === 'dustbin-enclosure'
                              ? 'graphite'
                              : undefined;

  return {
    kind,
    ...(defaultStyle ? { style: defaultStyle } : {}),
    ...(kind === 'window'
      ? { borderStyle: DEFAULT_WINDOW_BORDER_STYLE }
      : {}),
    ...(kind === 'balcony' || String(kind).startsWith('tpl-balcony-')
      ? {
          railingStyle: (kind === 'tpl-balcony-ms-rail' || kind === 'tpl-balcony-jaali-privacy'
            ? 'ms-steel'
            : kind === 'tpl-balcony-terrace-swing'
              ? 'parapet-wall'
              : DEFAULT_BALCONY_RAILING_STYLE) as BalconyRailingStyle,
          frameStyle: (kind === 'tpl-balcony-recessed-niche'
            ? 'recessed'
            : DEFAULT_BALCONY_FRAME_STYLE) as BalconyFrameStyle,
        }
      : {}),
    ...(supportsCurtainKind(kind)
      ? { curtainStyle: DEFAULT_CURTAIN_STYLE }
      : {}),
    ...(supportsRevealKind(kind)
      ? { revealDepthInches: DEFAULT_REVEAL_DEPTH_INCHES }
      : {}),
    ...(supportsRecessKind(kind)
      ? { recessDepthInches: getDefaultRecessDepthInches(kind) }
      : {}),
    label: def.name,
    isCustomLabel: false,
    color: initialColor,
    ...(kind === 'diamond-jaali-panel'
      ? { secondaryColor: '#16233F', accentColor: '#6E452B' }
      : {}),
    ...(BOSS_GRAMMAR_DEFAULT_COLORS[kind] ?? {}),
    ...(initialMaterialFinish ? { materialFinish: initialMaterialFinish } : {}),
    xInches,
    yInches,
    widthInches,
    heightInches,
  };
}

/**
 * Computes a sensible quick-place position when the user clicks/taps an item
 * in the library without dragging.
 */
export function computeQuickPlacement(
  kind: ElementKind,
  model: ElevationModel,
  existingCount: number,
  snapEnabled: boolean
): Omit<FacadeElement, 'id'> {
  const def = getElementDefinition(kind);
  const staggerOffset = ((existingCount % 3) - 1) * 24;
  const centerX = model.plotWidthInches / 2 + staggerOffset;

  let targetY: number;
  if (isRoofElementKind(kind)) {
    targetY = model.parapetTopInches;
  } else if (kind === 'cornice') {
    targetY = model.terraceLevelInches - def.defaultHeightInches;
  } else if (
    isCompoundElementKind(kind) ||
    kind === 'plinth-steps' ||
    kind === 'plinth-band' ||
    kind === 'guard-room' ||
    kind === 'car-porch' ||
    kind === 'parking-shed' ||
    kind === 'bicycle-stand' ||
    kind === 'outdoor-bench' ||
    kind === 'dustbin-enclosure'
  ) {
    targetY = 0;
  } else if (
    kind === 'horizontal-band' ||
    kind === 'cantilever-slab-leds' ||
    kind === 'cantilever-slab-projection'
  ) {
    targetY = model.floors[0].slabTopInches;
  } else if (
    kind === 'drop-wall' ||
    kind === 'gate-transom-grille' ||
    kind === 'beam-projection' ||
    kind === 'drop-beam' ||
    kind === 'column-capital' ||
    kind === 'corbel' ||
    kind === 'corbel-row' ||
    kind === 'dentil-cornice' ||
    kind === 'cove-cornice'
  ) {
    targetY = model.floors[0].ceilingLevelInches - def.defaultHeightInches / 2;
  } else if (kind === 'decorative-rafters') {
    const topFloor = model.floors[model.floors.length - 1] ?? model.floors[0];
    targetY = topFloor.ceilingLevelInches - 6;
  } else if (kind === 'concealed-light') {
    targetY = model.floors[0].ceilingLevelInches - 2;
  } else if (kind === 'balcony-ceiling-light') {
    const firstUpper = model.floors[1] ?? model.floors[0];
    targetY = firstUpper.ceilingLevelInches - 3;
  } else if (
    kind === 'nameplate-plaque' ||
    kind === 'letter-box' ||
    kind === 'electrical-meter-box'
  ) {
    const targetFloor = model.floors[0];
    targetY = targetFloor.floorLevelInches + 54;
  } else if (kind === 'cctv-camera') {
    const targetFloor = model.floors[0];
    targetY = targetFloor.floorLevelInches + 96;
  } else if (kind === 'ac-outdoor-unit' || kind === 'ac-grill-enclosure') {
    const targetFloor = model.floors[1] ?? model.floors[0];
    targetY = targetFloor.floorLevelInches + 72;
  } else if (
    kind === 'sunshade-chajja' ||
    kind === 'architrave-band' ||
    kind === 'continuous-lintel-band'
  ) {
    const targetFloor = model.floors[1] ?? model.floors[0];
    targetY = targetFloor.floorLevelInches + 84 + def.defaultHeightInches / 2;
  } else if (kind === 'wall-light' || kind === 'up-down-light') {
    const targetFloor = model.floors[0];
    targetY = targetFloor.floorLevelInches + 66;
  } else if (kind === 'horizontal-groove' || kind === 'thin-lines') {
    const targetFloor = model.floors[1] ?? model.floors[0];
    const verticalStagger = (existingCount % 3) * 18;
    targetY = targetFloor.floorLevelInches + 42 + verticalStagger;
  } else if (
    kind === 'door' ||
    kind === 'royal-teak-door' ||
    kind === 'double-foyer-entrance' ||
    kind === 'glass-panel-door' ||
    kind === 'french-door' ||
    kind === 'door-with-sidelights' ||
    kind === 'door-with-steps' ||
    kind === 'dutch-door' ||
    kind === 'flush-grooved-door' ||
    kind === 'steel-security-door' ||
    kind === 'louvered-door' ||
    kind === 'arched-top-door' ||
    kind === 'pivot-door' ||
    kind === 'bi-fold-door' ||
    kind === 'pocket-sliding-door' ||
    kind === 'six-panel-door' ||
    kind === 'vision-slit-door' ||
    kind === 'sectional-garage-door' ||
    kind === 'rolling-shutter' ||
    kind === 'square-column' ||
    kind === 'round-column' ||
    kind === 'pilaster' ||
    kind === 'corner-pillar-groove' ||
    kind === 'stone-quoin-corner' ||
    kind === 'arch' ||
    kind === 'planter-box' ||
    kind === 'wall-base-mass' ||
    kind === 'rainwater-pipe'
  ) {
    targetY = model.floors[0].floorLevelInches + 24;
  } else if (kind === 'double-height-balcony') {
    const startFloor =
      model.floors.length >= 3 ? model.floors[1] : model.floors[0];
    targetY = startFloor.floorLevelInches + 24;
  } else if (
    kind === 'balcony' ||
    kind === 'cantilever-balcony' ||
    kind === 'juliet-balcony' ||
    kind === 'planter-edge-balcony' ||
    kind === 'corner-balcony' ||
    kind === 'pergola-top-balcony' ||
    kind === 'curved-balcony' ||
    kind === 'privacy-screen-balcony' ||
    kind === 'bay-balcony' ||
    kind === 'ac-ledge-balcony' ||
    kind === 'recessed-balcony' ||
    kind === 'jaali-front-balcony' ||
    kind === 'terrace-balcony' ||
    kind === 'pergola-planter-balcony' ||
    kind === 'storage-box-balcony' ||
    kind === 'swing-balcony' ||
    kind === 'bar-counter-balcony' ||
    kind === 'french-door-balcony' ||
    kind === 'balcony-glass-slider' ||
    kind === 'ms-vertical-railing' ||
    kind === 'ms-horizontal-railing' ||
    kind === 'cnc-jaali-rail' ||
    kind === 'ss-pipe-railing' ||
    kind === 'frameless-glass-railing' ||
    kind === 'stone-baluster-railing' ||
    kind === 'wooden-slat-railing' ||
    kind === 'ms-square-tube-railing' ||
    kind === 'wire-rope-railing' ||
    kind === 'perforated-sheet-railing' ||
    kind === 'diagonal-cross-railing' ||
    kind === 'glass-handrail-railing' ||
    kind === 'cast-iron-ornate-railing' ||
    kind === 'wood-ms-hybrid-railing' ||
    kind === 'glass-posts-railing' ||
    kind === 'ms-flat-bar-railing' ||
    kind === 'chain-link-railing' ||
    kind === 'staircase-glazing' ||
    kind === 'pergola' ||
    kind === 'vertical-fin' ||
    kind === 'slim-strip' ||
    kind === 'parallel-strips' ||
    kind === 'cladding-panel' ||
    kind === 'slotted-accent-strip' ||
    kind === 'jaali-screen' ||
    kind === 'decorative-panel' ||
    kind === 'leaf-jaali-screen' ||
    kind === 'c-channel-box-band' ||
    kind === 'vertical-ms-louver-fins' ||
    kind === 'hpl-wood-plank-wall' ||
    kind === 'travertine-stone-panel' ||
    kind === 'exposed-brick-panel' ||
    kind === 'random-rubble-stone-panel' ||
    kind === 'wpc-wood-panel' ||
    kind === 'acp-panel' ||
    kind === 'cement-texture-panel' ||
    kind === 'vertical-groove-panel' ||
    kind === 'horizontal-slat-panel' ||
    kind === 'tile-cladding-panel' ||
    kind === 'terracotta-panel' ||
    kind === 'metal-mesh-panel' ||
    kind === 'fluted-stone-panel' ||
    kind === 'stacked-stone-panel' ||
    kind === 'brick-jaali-panel' ||
    kind === 'marble-panel' ||
    kind === 'granite-panel' ||
    kind === 'sandstone-panel' ||
    kind === 'kota-stone-panel' ||
    kind === 'laminate-panel' ||
    kind === 'concrete-board-panel' ||
    kind === 'shingle-panel' ||
    kind === 'clothes-drying-stand'
  ) {
    const firstUpper = model.floors[1] ?? model.floors[0];
    targetY = firstUpper.floorLevelInches + 24;
  } else {
    const targetFloor = model.floors[1] ?? model.floors[0];
    targetY = targetFloor.floorLevelInches + 48;
  }

  return computeDropPlacement(kind, centerX, targetY, model, snapEnabled);
}

let elementSeq = 1;
export function createElementId(): string {
  elementSeq += 1;
  return `el-${Date.now().toString(36)}-${elementSeq}`;
}
