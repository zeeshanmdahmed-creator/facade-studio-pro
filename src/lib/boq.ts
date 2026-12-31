import {
  MATERIAL_SWATCHES,
  getMaterialSwatchById,
  parseStrictHex6,
} from './colors';
import { ElevationModel, formatInches } from './elevation';
import {
  ElementKind,
  FacadeElement,
  clampRecessDepthInches,
  getBalconyRailingStyleName,
  getDefaultRecessDepthInches,
  supportsRecessKind,
  getElementDefinition,
  getStyleDefinition,
} from './elements';

/**
 * Architectural mark prefix per element kind (W1, W2 for windows; D1, D2 for doors;
 * B1, B2 for balconies; unique prefixes for every library element).
 */
export const ELEMENT_MARK_PREFIX: Record<ElementKind, string> = {
  'staircase-interior-glazing': 'SIG',
  'timber-oculus-slat-screen': 'TOS',
  'angled-bifold-shutters': 'ABS',
  'curved-rcc-c-frame': 'CRF',
  'interlocking-l-frame-band': 'ILF',
  'arched-portal-compound-gate': 'APG',
  'cascading-balcony-planter': 'CBP',
  'pill-arch-stone-window': 'PAW',
  'perspective-driveway-apron': 'PDA',
  'architectural-sheet-frame': 'ASF',
  'tpl-balcony-glass-rail': 'BTG',
  'tpl-balcony-ms-rail': 'BTM',
  'tpl-balcony-recessed-niche': 'BTR',
  'tpl-balcony-planter': 'BTP',
  'tpl-balcony-pergola': 'BTE',
  'tpl-balcony-curved': 'BTC',
  'tpl-balcony-double-height': 'BTD',
  'tpl-balcony-jaali-privacy': 'BTJ',
  'tpl-balcony-frame-box': 'BTF',
  'tpl-balcony-terrace-swing': 'BTS',
  'x-beam-wall-washer': 'XBW',
  'voronoi-cnc-jali': 'VCJ',
  'circle-cutout-pilaster': 'CCP',
  'slotted-ladder-pier': 'SLP',
  'niche-bar-parapet': 'NBP',
  't-post-glass-rail': 'TPG',
  'scalloped-twin-arch-fascia': 'STF',
  'checkered-ramp-steps': 'CRS',
  'tpl-balcony-navy-groove': 'BTN',
  'tpl-balcony-ochre-voronoi': 'BTO',
  'tpl-balcony-twin-arch': 'BTA',
  'tpl-balcony-niche-bar': 'BTQ',
  'tpl-balcony-t-post-glass': 'BTT',
  'tpl-balcony-slotted-pier': 'BTL',
  window: 'W',
  door: 'D',
  balcony: 'B',
  'toilet-vent': 'V',
  'rolling-shutter': 'RS',
  'open-parking-bay': 'OPB',
  'balcony-back-window-wall': 'BBW',
  'horizontal-band': 'HB',
  cornice: 'CN',
  'vertical-fin': 'VF',
  'slim-strip': 'SS',
  'parallel-strips': 'PS',
  'horizontal-groove': 'HG',
  'thin-lines': 'TL',
  'decorative-rafters': 'DR',
  pergola: 'PG',
  'wall-light': 'WL',
  'up-down-light': 'UL',
  'concealed-light': 'CL',
  'balcony-ceiling-light': 'BL',
  'main-gate': 'MG',
  'wicket-gate': 'WG',
  'compound-wall': 'CW',
  'gate-pillar': 'GP',
  'plinth-steps': 'ST',
  'square-column': 'SC',
  'round-column': 'RC',
  arch: 'AR',
  'cladding-panel': 'CP',
  'slotted-accent-strip': 'SA',
  'jaali-screen': 'JS',
  'nameplate-plaque': 'NP',
  'planter-box': 'PB',
  'decorative-panel': 'DP',
  'drop-wall': 'DW',
  'leaf-jaali-screen': 'LJ',
  'gate-transom-grille': 'GT',
  'exhaust-fan': 'EF',
  'box-bay-window': 'BW',
  'corner-l-window': 'LW',
  'staircase-glazing': 'SG',
  'louvered-ventilator': 'LV',
  'royal-teak-door': 'TD',
  'double-foyer-entrance': 'FE',
  'balcony-glass-slider': 'GS',
  'ms-vertical-railing': 'VR',
  'ms-horizontal-railing': 'HR',
  'cnc-jaali-rail': 'JR',
  'roof-pergola-canopy': 'PC',
  'staircase-mumty-room': 'MR',
  'overhead-water-tank-stand': 'OT',
  'ms-wood-sliding-gate': 'MS',
  'royal-double-swing-gate': 'RG',
  'pedestrian-wicket-gate': 'PW',
  'compound-wall-panel': 'WP',
  'gate-pillar-led-lamp': 'PL',
  'wall-base-mass': 'RM',
  'c-channel-box-band': 'CB',
  'cantilever-slab-leds': 'CS',
  'vertical-ms-louver-fins': 'LF',
  'hpl-wood-plank-wall': 'HP',
  'travertine-stone-panel': 'TP',
  'exposed-brick-panel': 'BP',
  'triple-casement-window': 'TC',
  'four-track-sliding-window': 'SW',
  'arched-window': 'AW',
  'round-window': 'RW',
  'slit-window': 'SL',
  'french-window': 'FW',
  'stone-frame-window': 'SF',
  'grille-window': 'GW',
  'glass-panel-door': 'GD',
  'french-door': 'FD',
  'door-with-sidelights': 'DS',
  'door-with-steps': 'DE',
  'sectional-garage-door': 'GA',
  'bi-fold-gate': 'BF',
  'sliding-gate': 'LG',
  'double-swing-gate': 'DG',
  'cantilever-balcony': 'BC',
  'juliet-balcony': 'JB',
  'planter-edge-balcony': 'BE',
  'corner-balcony': 'KB',
  'pergola-top-balcony': 'BT',
  'ss-pipe-railing': 'SP',
  'frameless-glass-railing': 'GR',
  'stone-baluster-railing': 'SB',
  'wooden-slat-railing': 'WR',
  'random-rubble-stone-panel': 'RR',
  'wpc-wood-panel': 'WC',
  'acp-panel': 'AC',
  'cement-texture-panel': 'CT',
  'vertical-groove-panel': 'VG',
  'horizontal-slat-panel': 'HS',
  'tile-cladding-panel': 'TI',
  'terracotta-panel': 'TR',
  'metal-mesh-panel': 'MM',
  'sloped-tile-roof': 'SR',
  'lift-headroom': 'LH',
  'ac-outdoor-unit': 'AU',
  'cctv-camera': 'CC',
  'letter-box': 'LB',
  'rainwater-pipe': 'RP',
  'sunshade-chajja': 'CJ',
  'ventilator-block': 'VB',
  skylight: 'SK',
  'solar-panel': 'PV',
  'awning-window': 'AN',
  'fixed-picture-window': 'FP',
  'casement-transom-window': 'TW',
  'ribbon-strip-window': 'RB',
  'projected-stone-sill-window': 'WS',
  'dutch-door': 'DD',
  'flush-grooved-door': 'FG',
  'steel-security-door': 'SD',
  'louvered-door': 'LD',
  'arched-top-door': 'AD',
  'laser-cut-jaali-gate': 'JG',
  'wooden-plank-gate': 'TG',
  'corrugated-sheet-gate': 'CG',
  'telescopic-sliding-gate': 'TS',
  'arched-top-gate': 'AG',
  'curved-balcony': 'CV',
  'privacy-screen-balcony': 'BS',
  'double-height-balcony': 'DB',
  'bay-balcony': 'BY',
  'ac-ledge-balcony': 'BA',
  'ms-square-tube-railing': 'SQ',
  'wire-rope-railing': 'CR',
  'perforated-sheet-railing': 'PF',
  'diagonal-cross-railing': 'XR',
  'glass-handrail-railing': 'GH',
  'fluted-stone-panel': 'FL',
  'stacked-stone-panel': 'LS',
  'brick-jaali-panel': 'BJ',
  'marble-panel': 'MB',
  'granite-panel': 'GN',
  'gable-roof-section': 'GB',
  'hip-roof-section': 'HF',
  'roof-terrace-planter': 'RT',
  'solar-water-heater': 'SH',
  'roof-access-hatch': 'RH',
  'beam-projection': 'BM',
  pilaster: 'PI',
  'column-capital': 'CA',
  'plinth-band': 'PN',
  'corner-pillar-groove': 'KP',
  'hopper-window': 'HW',
  'tilt-and-turn-window': 'TT',
  'oriel-window': 'OW',
  'clerestory-window': 'CH',
  'square-bay-window': 'BQ',
  'pivot-door': 'PD',
  'bi-fold-door': 'BD',
  'pocket-sliding-door': 'PK',
  'six-panel-door': 'SX',
  'vision-slit-door': 'VS',
  'picket-gate': 'PT',
  'mesh-gate': 'MH',
  'cantilever-gate': 'KG',
  'garden-gate': 'GG',
  'recessed-balcony': 'BR',
  'jaali-front-balcony': 'JF',
  'terrace-balcony': 'TB',
  'pergola-planter-balcony': 'PP',
  'cast-iron-ornate-railing': 'CI',
  'wood-ms-hybrid-railing': 'WM',
  'glass-posts-railing': 'GL',
  'ms-flat-bar-railing': 'FB',
  'chain-link-railing': 'LK',
  'sandstone-panel': 'SN',
  'kota-stone-panel': 'KT',
  'laminate-panel': 'LM',
  'concrete-board-panel': 'FC',
  'shingle-panel': 'SI',
  chimney: 'CM',
  'roof-vent': 'RV',
  'terrace-shade-sail': 'TF',
  'guard-room': 'GM',
  'car-porch': 'PH',
  'parking-shed': 'PA',
  'ac-grill-enclosure': 'AE',
  'electrical-meter-box': 'EM',
  'cantilever-slab-projection': 'CX',
  'drop-beam': 'DM',
  'architrave-band': 'AB',
  'stone-quoin-corner': 'QC',
  'continuous-lintel-band': 'LN',
  'bicycle-stand': 'BK',
  'outdoor-bench': 'OB',
  'dustbin-enclosure': 'DU',
  'clothes-drying-stand': 'CD',
  'storage-box-balcony': 'BX',
  'swing-balcony': 'BG',
  'bar-counter-balcony': 'BB',
  'french-door-balcony': 'FR',
  'staircase-mumty': 'SM',
  'overhead-water-tank': 'WT',
  'corner-window-wrap': 'KW',
  'skylight-window': 'YL',
  'louvered-top-window': 'LT',
  'carved-teak-door': 'KD',
  'glass-pivot-door': 'PX',
  'arched-double-door': 'AA',
  'ms-designer-gate': 'MD',
  'wood-steel-combo-gate': 'WO',
  'hanging-planter-balcony': 'HN',
  'glass-corner-balcony': 'GC',
  'bamboo-railing': 'BO',
  'terracotta-jaali-railing': 'TJ',
  'sandstone-jaali-panel': 'SJ',
  'diamond-jaali-panel': 'DJ',
  'wood-plank-cladding': 'WK',
  'roof-garden-bed': 'RO',
  'terrace-pergola-roof': 'PR',
  'corner-column-cladding': 'KC',
  'stepped-parapet-band': 'EP',
  'house-number-plaque': 'HU',
  'wall-mounted-planter': 'MP',
  'sloped-canopy-roof': 'CY',
  'corner-wrap-balcony': 'WB',
  'stone-pillar-band': 'AI',
  'hanging-planter': 'AJ',
  'planter-bed': 'AF',
  'tropical-plant': 'TZ',
  'lawn-strip': 'AK',
  'road-curb': 'RD',
  'landscape-tree': 'TE',
  'bollard-light': 'AH',
  'entrance-steps': 'EN',
  'external-staircase': 'ES',
  corbel: 'CO',
  'corbel-row': 'KR',
  'dentil-cornice': 'DN',
  'cove-cornice': 'VE',
  'wood-slat-slit-screen': 'WSS',
  'recessed-balcony-wood-soffit': 'RBS',
  'stone-gate-pillar-planter': 'GPP',
  'charcoal-grid-panel': 'CGP',
  'frame-box-balcony': 'FBB',
  'entrance-wood-sconce-panel': 'EW',
  'terrace-glass-planter-railing': 'TGR',
  'vertical-bar-compound-gate': 'VBG',
  'curtain-interior': 'CU',
  'neem-tree': 'NT',
  'palm-tree': 'PM',
  bougainvillea: 'BV',
  'shrub-plant': 'SHP',
  'deep-reveal-window': 'DV',
  'cantilever-soffit-slab': 'CSS',
  'side-return-wall': 'SRW',
  'perforated-metal-screen': 'PMS',
  'rounded-frame-balcony': 'RF',
  'arched-soffit-balcony': 'ASB',
  'timber-louver-shutters': 'TLS',
  'geometric-laser-screen': 'GLS',
  'car-silhouette': 'CAR',
  'scale-figure': 'SGF',
  'jharokha-balcony': 'JH',
  'deep-verandah-colonnade': 'VC',
  'eggcrate-brise-soleil': 'EB',
  'angled-fin-array': 'AFA',
  'void-cube-frame': 'VCF',
  'offset-stacked-box': 'OSB',
  'glass-penthouse-box': 'GPB',
  'chhatri-pavilion': 'CHP',
  'barrel-vault-roof': 'BVR',
  'dormer-window': 'DMW',
  'octagonal-turret': 'OCT',
  'double-skin-brick-screen': 'DSB',
  'mashrabiya-screen-box': 'MSB',
  'pooja-niche': 'PJN',
  'tulsi-vrindavan': 'TV',
  'otta-sitout-platform': 'OS',
  'torana-gateway-arch': 'TA',
  'paving-apron': 'PVA',
  'rangoli-threshold': 'RGT',
  'overhanging-branch-frame': 'OBF',
  'neighbour-silhouettes': 'NS',
  'dappled-tree-shadow': 'DTS',
  'scooter-silhouette': 'SCT',
  'open-casement-shutter': 'OC',
  'safety-grill-box': 'SGB',
  'retractable-fabric-awning': 'FA',
  'shopfront-signboard': 'SFS',
  'utility-louver-tower': 'UT',
  'glass-lift-tower': 'GLT',
  'window-seat-box': 'WSB',
};

const EXTRA_FINISH_COLOR_NAMES: Record<string, string> = {
  '#7A5135': 'Wood brown',
  '#223855': 'Navy',
  '#8B5A3C': 'Walnut wood',
  '#5C4332': 'Dark walnut',
  '#5C3D28': 'Dark walnut',
  '#4A3324': 'Dark walnut',
  '#6E4730': 'Dark walnut',
  '#1E293B': 'Slate dark',
  '#7A1F2B': 'Deep maroon',
  '#D6CFC2': 'Warm stone',
  '#CFC8BC': 'Warm stone',
  '#D8D3C8': 'Warm stone',
  '#D6CFC4': 'Warm stone',
  '#E6E0D5': 'Warm stone',
  '#E5E0D5': 'Warm stone',
  '#E5E0D6': 'Warm stone',
  '#E8E2D8': 'Warm stone',
  '#E6E0D6': 'Warm stone',
  '#E2E8F0': 'Light grey',
  '#C2CAD2': 'Brushed SS',
  '#B0B8C2': 'Silver metallic',
  '#B7BDC2': 'Fibre cement',
  '#7C6A5B': 'Weathered shingle',
  '#E5D9C3': 'Canvas beige',
};

export interface BoqScheduleRow {
  kind: ElementKind;
  marks: string[];
  marksLabel: string;
  typeLabel: string;
  sizeLabel: string;
  qty: number;
  widthFeet: number;
  heightFeet: number;
  areaEachSqFt: number;
  totalAreaSqFt: number;
  finishLabel: string;
  colorHex: string;
}

export interface BoqTypeTotal {
  kind: ElementKind;
  typeLabel: string;
  qty: number;
  totalAreaSqFt: number;
}

export interface BoqFinishTotal {
  finishLabel: string;
  colorHex: string;
  qty: number;
  totalAreaSqFt: number;
}

export interface BoqSummary {
  rows: BoqScheduleRow[];
  totalsByType: BoqTypeTotal[];
  totalsByFinish: BoqFinishTotal[];
  totalQty: number;
  totalAreaSqFt: number;
}

/**
 * Resolves a canonical 6-digit hex colour to a friendly architectural finish name,
 * falling back to the exact uppercase hex string for custom colours.
 */
export function resolveColorFinishName(hex: string): string {
  const normalized = parseStrictHex6(hex) ?? '#FFFFFF';
  const swatch = MATERIAL_SWATCHES.find(
    (c) => c.hex.toUpperCase() === normalized
  );
  if (swatch) return swatch.name;
  return EXTRA_FINISH_COLOR_NAMES[normalized] ?? normalized;
}

/**
 * Computes a descriptive Finish / Material label for a placed elevation element.
 */
export function getElementFinishLabel(el: FacadeElement): string {
  const base = getElementFinishLabelInner(el);
  if (!supportsRecessKind(el.kind)) return base;
  const d = clampRecessDepthInches(el.recessDepthInches ?? getDefaultRecessDepthInches(el.kind));
  return d > 0 ? `${base} · ${d}" recess box (returns+soffit+back wall)` : base;
}

function getElementFinishLabelInner(el: FacadeElement): string {
  const explicitSwatch = getMaterialSwatchById(el.materialFinish);
  const colorName = explicitSwatch
    ? explicitSwatch.name
    : resolveColorFinishName(el.color);

  if (el.kind === 'balcony') {
    const railName = getBalconyRailingStyleName(el.railingStyle);
    return railName === 'Parapet wall'
      ? `${railName} – ${colorName}`
      : `${railName} railing – ${colorName}`;
  }

  if (
    el.kind === 'cantilever-balcony' ||
    el.kind === 'juliet-balcony' ||
    el.kind === 'corner-balcony' ||
    el.kind === 'curved-balcony' ||
    el.kind === 'bay-balcony'
  ) {
    return `Glass railing – ${colorName}`;
  }

  if (el.kind === 'privacy-screen-balcony') {
    return `Glass + Privacy Screen – ${colorName}`;
  }

  if (el.kind === 'double-height-balcony') {
    return `Double-Height Glass – ${colorName}`;
  }

  if (el.kind === 'ac-ledge-balcony') {
    return `Glass + AC Ledge – ${colorName}`;
  }

  if (el.kind === 'planter-edge-balcony') {
    return `Glass + Planter – ${colorName}`;
  }

  if (el.kind === 'pergola-top-balcony') {
    return `Glass + Pergola – ${colorName}`;
  }

  if (el.kind === 'recessed-balcony') {
    return `Recessed Glass – ${colorName}`;
  }

  if (el.kind === 'jaali-front-balcony') {
    return `CNC Jaali Front – ${colorName}`;
  }

  if (el.kind === 'terrace-balcony') {
    return `Parapet + Planter – ${colorName}`;
  }

  if (el.kind === 'pergola-planter-balcony') {
    return `Pergola + Glass + Planter – ${colorName}`;
  }

  if (el.kind === 'storage-box-balcony') {
    return `Glass + Storage Box – ${colorName}`;
  }

  if (el.kind === 'swing-balcony') {
    return `Glass + Swing – ${colorName}`;
  }

  if (el.kind === 'bar-counter-balcony') {
    return `Glass + Bar Counter – ${colorName}`;
  }

  if (el.kind === 'french-door-balcony') {
    return `Glass + French Doors – ${colorName}`;
  }

  if (
    el.kind === 'window' ||
    el.kind === 'box-bay-window' ||
    el.kind === 'corner-l-window' ||
    el.kind === 'staircase-glazing' ||
    el.kind === 'balcony-glass-slider' ||
    el.kind === 'triple-casement-window' ||
    el.kind === 'four-track-sliding-window' ||
    el.kind === 'arched-window' ||
    el.kind === 'round-window' ||
    el.kind === 'slit-window' ||
    el.kind === 'french-window' ||
    el.kind === 'stone-frame-window' ||
    el.kind === 'grille-window' ||
    el.kind === 'glass-panel-door' ||
    el.kind === 'french-door' ||
    el.kind === 'skylight' ||
    el.kind === 'awning-window' ||
    el.kind === 'fixed-picture-window' ||
    el.kind === 'casement-transom-window' ||
    el.kind === 'ribbon-strip-window' ||
    el.kind === 'projected-stone-sill-window' ||
    el.kind === 'hopper-window' ||
    el.kind === 'tilt-and-turn-window' ||
    el.kind === 'oriel-window' ||
    el.kind === 'clerestory-window' ||
    el.kind === 'square-bay-window' ||
    (el.kind === 'door' && el.style === 'glass-slider')
  ) {
    return `Glazed – ${colorName}`;
  }

  if (
    el.kind === 'louvered-ventilator' ||
    el.kind === 'vertical-ms-louver-fins' ||
    el.kind === 'louvered-door'
  ) {
    return `Louvered – ${colorName}`;
  }

  if (el.kind === 'c-channel-box-band') {
    return `Box Band – ${colorName}`;
  }

  if (el.kind === 'cantilever-slab-leds') {
    return `Cantilever + LED – ${colorName}`;
  }

  if (el.kind === 'hpl-wood-plank-wall') {
    return `HPL Cladding – ${colorName}`;
  }

  if (el.kind === 'laminate-panel') {
    return `HPL Laminate – ${colorName}`;
  }

  if (
    el.kind === 'travertine-stone-panel' ||
    el.kind === 'random-rubble-stone-panel' ||
    el.kind === 'fluted-stone-panel' ||
    el.kind === 'stacked-stone-panel' ||
    el.kind === 'sandstone-panel' ||
    el.kind === 'kota-stone-panel'
  ) {
    return `Stone Cladding – ${colorName}`;
  }

  if (el.kind === 'marble-panel') {
    return `Marble Cladding – ${colorName}`;
  }

  if (el.kind === 'granite-panel') {
    return `Granite Cladding – ${colorName}`;
  }

  if (el.kind === 'wpc-wood-panel') {
    return `WPC Cladding – ${colorName}`;
  }

  if (el.kind === 'acp-panel') {
    return `ACP Cladding – ${colorName}`;
  }

  if (el.kind === 'cement-texture-panel') {
    return `Cement Cladding – ${colorName}`;
  }

  if (el.kind === 'concrete-board-panel') {
    return `Fibre Cement Board – ${colorName}`;
  }

  if (el.kind === 'shingle-panel') {
    return `Shingle Cladding – ${colorName}`;
  }

  if (el.kind === 'vertical-groove-panel') {
    return `Grooved Panel – ${colorName}`;
  }

  if (el.kind === 'horizontal-slat-panel') {
    return `Slat Cladding – ${colorName}`;
  }

  if (el.kind === 'tile-cladding-panel') {
    return `Tile Cladding – ${colorName}`;
  }

  if (el.kind === 'terracotta-panel') {
    return `Terracotta Cladding – ${colorName}`;
  }

  if (el.kind === 'metal-mesh-panel') {
    return `Metal Mesh – ${colorName}`;
  }

  if (
    el.kind === 'sloped-tile-roof' ||
    el.kind === 'gable-roof-section' ||
    el.kind === 'hip-roof-section'
  ) {
    return `Tile Roof – ${colorName}`;
  }

  if (el.kind === 'roof-terrace-planter') {
    return `Planter – ${colorName}`;
  }

  if (el.kind === 'exposed-brick-panel') {
    return `Brick Cladding – ${colorName}`;
  }

  if (el.kind === 'brick-jaali-panel') {
    return `Brick Jaali – ${colorName}`;
  }

  if (el.kind === 'cladding-panel') {
    return `Cladding – ${colorName}`;
  }

  if (
    el.kind === 'jaali-screen' ||
    el.kind === 'leaf-jaali-screen' ||
    el.kind === 'cnc-jaali-rail' ||
    el.kind === 'laser-cut-jaali-gate'
  ) {
    return `Jaali – ${colorName}`;
  }

  if (
    el.kind === 'ms-wood-sliding-gate' ||
    el.kind === 'wooden-plank-gate'
  ) {
    return `MS + Wood – ${colorName}`;
  }

  if (el.kind === 'frameless-glass-railing') {
    return `Frameless Glass – ${colorName}`;
  }

  if (el.kind === 'glass-handrail-railing') {
    return `Glass + SS Handrail – ${colorName}`;
  }

  if (el.kind === 'glass-posts-railing') {
    return `Glass + SS Posts – ${colorName}`;
  }

  if (el.kind === 'cast-iron-ornate-railing') {
    return `Cast Iron – ${colorName}`;
  }

  if (el.kind === 'wood-ms-hybrid-railing') {
    return `Wood + MS Railing – ${colorName}`;
  }

  if (el.kind === 'stone-baluster-railing') {
    return `Stone Railing – ${colorName}`;
  }

  if (el.kind === 'wooden-slat-railing') {
    return `Timber Railing – ${colorName}`;
  }

  if (
    el.kind === 'main-gate' ||
    el.kind === 'wicket-gate' ||
    el.kind === 'royal-double-swing-gate' ||
    el.kind === 'pedestrian-wicket-gate' ||
    el.kind === 'bi-fold-gate' ||
    el.kind === 'sliding-gate' ||
    el.kind === 'double-swing-gate' ||
    el.kind === 'sectional-garage-door' ||
    el.kind === 'gate-transom-grille' ||
    el.kind === 'rolling-shutter' ||
    el.kind === 'ms-vertical-railing' ||
    el.kind === 'ms-horizontal-railing' ||
    el.kind === 'ss-pipe-railing' ||
    el.kind === 'ms-square-tube-railing' ||
    el.kind === 'wire-rope-railing' ||
    el.kind === 'perforated-sheet-railing' ||
    el.kind === 'diagonal-cross-railing' ||
    el.kind === 'ms-flat-bar-railing' ||
    el.kind === 'chain-link-railing' ||
    el.kind === 'steel-security-door' ||
    el.kind === 'corrugated-sheet-gate' ||
    el.kind === 'telescopic-sliding-gate' ||
    el.kind === 'arched-top-gate' ||
    el.kind === 'mesh-gate' ||
    el.kind === 'cantilever-gate'
  ) {
    return `Metal – ${colorName}`;
  }

  if (el.kind === 'ac-outdoor-unit') {
    return `AC outdoor unit + brackets – ${colorName}`;
  }

  if (el.kind === 'curtain-interior') {
    return `Curtains + interior behind glass – ${colorName}`;
  }

  if (el.kind === 'deep-reveal-window') {
    return `Deep reveal glazed (${el.revealDepthInches ?? 9}" reveal) – ${colorName}`;
  }

  if (el.kind === 'cctv-camera') {
    return `Fixture – ${colorName}`;
  }

  if (el.kind === 'letter-box') {
    return `Metal – ${colorName}`;
  }

  if (el.kind === 'rainwater-pipe') {
    return `Drainage – ${colorName}`;
  }

  if (el.kind === 'sunshade-chajja') {
    return `RCC Chajja – ${colorName}`;
  }

  if (el.kind === 'ventilator-block') {
    return `Precast Block – ${colorName}`;
  }

  if (el.kind === 'solar-panel') {
    return `Solar PV – ${colorName}`;
  }

  if (el.kind === 'solar-water-heater') {
    return `Solar Heater – ${colorName}`;
  }

  if (el.kind === 'roof-access-hatch') {
    return `Metal Hatch – ${colorName}`;
  }

  if (el.kind === 'chimney') {
    return `Chimney Stack – ${colorName}`;
  }

  if (el.kind === 'roof-vent') {
    return `Roof Vent – ${colorName}`;
  }

  if (el.kind === 'terrace-shade-sail') {
    return `Fabric Shade Sail – ${colorName}`;
  }

  if (el.kind === 'guard-room') {
    return `Guard Cabin – ${colorName}`;
  }

  if (el.kind === 'car-porch') {
    return `Car Porch – ${colorName}`;
  }

  if (el.kind === 'parking-shed') {
    return `Parking Shed – ${colorName}`;
  }

  if (el.kind === 'ac-grill-enclosure') {
    return `AC Enclosure – ${colorName}`;
  }

  if (el.kind === 'electrical-meter-box') {
    return `Meter Box – ${colorName}`;
  }

  if (el.kind === 'cantilever-slab-projection') {
    return `Cantilever Slab – ${colorName}`;
  }

  if (el.kind === 'drop-beam') {
    return `Drop Beam – ${colorName}`;
  }

  if (el.kind === 'architrave-band') {
    return `Architrave Band – ${colorName}`;
  }

  if (el.kind === 'stone-quoin-corner') {
    return `Stone Quoins – ${colorName}`;
  }

  if (el.kind === 'continuous-lintel-band') {
    return `Lintel Band – ${colorName}`;
  }

  if (el.kind === 'bicycle-stand') {
    return `MS Bicycle Stand – ${colorName}`;
  }

  if (el.kind === 'outdoor-bench') {
    return `Garden Bench – ${colorName}`;
  }

  if (el.kind === 'dustbin-enclosure') {
    return `Dustbin Housing – ${colorName}`;
  }

  if (el.kind === 'clothes-drying-stand') {
    return `Drying Stand – ${colorName}`;
  }

  if (el.kind === 'beam-projection') {
    return `RCC Beam – ${colorName}`;
  }

  if (el.kind === 'pilaster') {
    return `Pilaster – ${colorName}`;
  }

  if (el.kind === 'column-capital') {
    return `Column Capital – ${colorName}`;
  }

  if (el.kind === 'plinth-band') {
    return `Plinth Band – ${colorName}`;
  }

  if (el.kind === 'corner-pillar-groove') {
    return `Corner Pillar – ${colorName}`;
  }

  if (el.kind === 'pivot-door') {
    return `Pivot Door – ${colorName}`;
  }

  if (el.kind === 'bi-fold-door') {
    return `Bi-Fold Door – ${colorName}`;
  }

  if (el.kind === 'pocket-sliding-door') {
    return `Pocket Door – ${colorName}`;
  }

  if (el.kind === 'six-panel-door') {
    return `Panelled Door – ${colorName}`;
  }

  if (el.kind === 'vision-slit-door') {
    return `Flush + Vision Glass – ${colorName}`;
  }

  if (el.kind === 'picket-gate') {
    return `Picket Gate – ${colorName}`;
  }

  if (el.kind === 'garden-gate') {
    return `Timber Gate – ${colorName}`;
  }

  if (
    el.kind === 'wall-light' ||
    el.kind === 'up-down-light' ||
    el.kind === 'concealed-light' ||
    el.kind === 'balcony-ceiling-light'
  ) {
    return `Lighting – ${colorName}`;
  }

  if (['corner-window-wrap','skylight-window','louvered-top-window','glass-pivot-door','glass-penthouse-box','glass-lift-tower','dormer-window'].includes(el.kind)) return `Glazed – ${colorName}`;
  if (['charcoal-grid-panel','diamond-jaali-panel','sandstone-jaali-panel','wood-plank-cladding','wood-slat-slit-screen','entrance-wood-sconce-panel','perforated-metal-screen','geometric-laser-screen','double-skin-brick-screen','mashrabiya-screen-box'].includes(el.kind)) return `Architectural Screen / Cladding – ${colorName}`;
  if (['frame-box-balcony','recessed-balcony-wood-soffit','rounded-frame-balcony','arched-soffit-balcony','corner-wrap-balcony','hanging-planter-balcony','glass-corner-balcony','jharokha-balcony'].includes(el.kind)) return `Balcony Assembly – ${colorName}`;
  if (['vertical-bar-compound-gate','ms-designer-gate','wood-steel-combo-gate','terrace-glass-planter-railing','bamboo-railing','terracotta-jaali-railing'].includes(el.kind)) return `Gate / Railing – ${colorName}`;

  if (el.kind === 'staircase-interior-glazing') return `Double-Height Glazing – ${colorName}`;
  if (el.kind === 'timber-oculus-slat-screen') return `Timber Oculus Screen – ${colorName}`;
  if (el.kind === 'angled-bifold-shutters') return `Louvered Timber Shutters – ${colorName}`;
  if (el.kind === 'curved-rcc-c-frame') return `Curved RCC Portal – ${colorName}`;
  if (el.kind === 'interlocking-l-frame-band') return `Projecting L-Frame – ${colorName}`;
  if (el.kind === 'arched-portal-compound-gate') return `Arched Portal + MS Gate – ${colorName}`;
  if (el.kind === 'cascading-balcony-planter') return `Planter + Trailing Vines – ${colorName}`;
  if (el.kind === 'pill-arch-stone-window') return `Stone Pier + Arched Glazing – ${colorName}`;
  if (el.kind === 'perspective-driveway-apron') return `Paved Driveway Apron – ${colorName}`;
  if (el.kind === 'architectural-sheet-frame') return `Drawing Sheet Border`;
  return colorName;
}

export function getScheduleTypeLabel(el: FacadeElement): string {
  const def = getElementDefinition(el.kind);
  if (
    (el.kind === 'window' || el.kind === 'door') &&
    el.style &&
    el.style !== 'standard'
  ) {
    const styleDef = getStyleDefinition(el.kind, el.style);
    if (styleDef) {
      return `${def.name} – ${styleDef.name}`;
    }
  }
  return def.name;
}

/**
 * Computes area in square feet (width × height) by converting exact feet-inches
 * dimensions into decimal feet.
 */
export function computeElementAreaSqFt(
  widthInches: number,
  heightInches: number
): { widthFeet: number; heightFeet: number; areaSqFt: number } {
  const widthFeet = Math.round(widthInches) / 12;
  const heightFeet = Math.round(heightInches) / 12;
  return {
    widthFeet,
    heightFeet,
    areaSqFt: widthFeet * heightFeet,
  };
}

export function formatSqFt(areaSqFt: number): string {
  return areaSqFt.toFixed(2);
}

/**
 * Builds the complete Bill of Quantities (BOQ) for an elevation's placed elements:
 * - Elements numbered left-to-right, bottom-to-top using type-specific marks (W1, D1, B1, ...)
 * - Identical elements (same type, size, and finish) grouped into shared schedule rows
 * - Per-element area & row total area in sq ft (decimal width × decimal height)
 * - Aggregated subtotals grouped by base element type and by finish/material
 */
export function buildBoqSummary(
  elements: readonly FacadeElement[],
  model?: ElevationModel
): BoqSummary {
  // Structural slab rows from geometry schema (per-floor slab above each
  // floor incl. penthouse slab): area = slab width x (depth approx via
  // front projection + 12ft room depth is NOT assumed — front band area
  // width x projection reported, thickness in size label).
  const slabRows: BoqScheduleRow[] = model ? model.floors.map((f) => {
    const wFt = f.slabWidthInches / 12;
    const projFt = Math.max(f.slabFrontProjectionInches, 3) / 12;
    const area = wFt * projFt;
    return {
      kind: 'cantilever-soffit-slab' as ElementKind,
      marks: [`SL${f.index + 1}`], marksLabel: `SL${f.index + 1}`,
      typeLabel: `${f.isTopFloor ? 'Penthouse slab' : `Slab above ${f.code}`} · ${f.slabSoffit} soffit`,
      sizeLabel: `${formatInches(f.slabWidthInches)} wide × ${formatInches(f.slabThicknessInches)} thick · proj ${formatInches(f.slabFrontProjectionInches)}`,
      qty: 1, widthFeet: wFt, heightFeet: f.slabThicknessInches / 12,
      areaEachSqFt: area, totalAreaSqFt: area,
      finishLabel: f.slabSoffit === 'wood' ? 'Wood soffit' : f.slabSoffit === 'curved' ? 'Curved soffit' : 'RCC slab band',
      colorHex: '#E8E2D6',
    };
  }) : [];
  const mergeSlabTotals = (typeList: BoqTypeTotal[], finishList: BoqFinishTotal[]) => {
    if (slabRows.length === 0) return { typeList, finishList };
    const slabArea = slabRows.reduce((sum, r) => sum + r.totalAreaSqFt, 0);
    const nextTypes: BoqTypeTotal[] = [...typeList, { kind: 'cantilever-soffit-slab' as ElementKind, typeLabel: 'Structural Slab Bands', qty: slabRows.length, totalAreaSqFt: slabArea }].sort((a,b)=>b.totalAreaSqFt-a.totalAreaSqFt);
    const finishMap = new Map(finishList.map((f)=>[f.finishLabel,{...f}]));
    for (const sRow of slabRows) { const ex=finishMap.get(sRow.finishLabel); if(ex){ex.qty+=sRow.qty;ex.totalAreaSqFt+=sRow.totalAreaSqFt;} else finishMap.set(sRow.finishLabel,{finishLabel:sRow.finishLabel,colorHex:sRow.colorHex,qty:sRow.qty,totalAreaSqFt:sRow.totalAreaSqFt}); }
    const nextFinishes=Array.from(finishMap.values()).sort((a,b)=>b.totalAreaSqFt-a.totalAreaSqFt||a.finishLabel.localeCompare(b.finishLabel));
    return {typeList:nextTypes,finishList:nextFinishes};
  };
  if (elements.length === 0) {
    const merged = mergeSlabTotals([], []);
    return { rows: slabRows, totalsByType: merged.typeList, totalsByFinish: merged.finishList, totalQty: slabRows.length, totalAreaSqFt: slabRows.reduce((a,r)=>a+r.totalAreaSqFt,0) };
  }

  // Shared corner pieces (canopy / wrap balcony drawn on Front + Side)
  // count once in the BOQ, not once per side.
  const seenShared = new Set<string>();
  const counted = elements.filter((el) => {
    if (!el.sharedCornerId) return true;
    if (seenShared.has(el.sharedCornerId)) return false;
    seenShared.add(el.sharedCornerId);
    return true;
  });
  const ordered = [...counted].sort((a, b) => {
    const dy = Math.round(a.yInches) - Math.round(b.yInches);
    if (dy !== 0) return dy;
    const dx = Math.round(a.xInches) - Math.round(b.xInches);
    if (dx !== 0) return dx;
    return a.id.localeCompare(b.id);
  });

  const kindCounters: Partial<Record<ElementKind, number>> = {};
  const kindFirstOrder = new Map<ElementKind, number>();
  let kindOrderSeq = 0;

  interface MutableGroup {
    kind: ElementKind;
    kindOrder: number;
    firstMarkNum: number;
    marks: string[];
    typeLabel: string;
    sizeLabel: string;
    widthFeet: number;
    heightFeet: number;
    areaEachSqFt: number;
    finishLabel: string;
    colorHex: string;
  }

  const groupMap = new Map<string, MutableGroup>();
  const typeTotalsMap = new Map<
    ElementKind,
    { kind: ElementKind; kindOrder: number; typeLabel: string; qty: number; totalAreaSqFt: number }
  >();
  const finishTotalsMap = new Map<
    string,
    { finishLabel: string; colorHex: string; qty: number; totalAreaSqFt: number }
  >();

  let totalAreaSqFt = 0;

  for (const el of ordered) {
    const nextNum = (kindCounters[el.kind] ?? 0) + 1;
    kindCounters[el.kind] = nextNum;

    if (!kindFirstOrder.has(el.kind)) {
      kindFirstOrder.set(el.kind, kindOrderSeq++);
    }
    const currentKindOrder = kindFirstOrder.get(el.kind) ?? 0;

    const prefix = ELEMENT_MARK_PREFIX[el.kind];
    const mark = `${prefix}${nextNum}`;
    const typeLabel = getScheduleTypeLabel(el);
    const wRounded = Math.round(el.widthInches);
    const hRounded = Math.round(el.heightInches);
    const sizeLabel = `${formatInches(wRounded)} × ${formatInches(hRounded)}`;
    const { widthFeet, heightFeet, areaSqFt } = computeElementAreaSqFt(
      wRounded,
      hRounded
    );
    const finishLabel = getElementFinishLabel(el);
    const colorHex = parseStrictHex6(el.color) ?? '#FFFFFF';

    totalAreaSqFt += areaSqFt;

    const groupKey = `${el.kind}|${typeLabel}|${wRounded}|${hRounded}|${finishLabel}`;
    const existing = groupMap.get(groupKey);
    if (existing) {
      existing.marks.push(mark);
    } else {
      groupMap.set(groupKey, {
        kind: el.kind,
        kindOrder: currentKindOrder,
        firstMarkNum: nextNum,
        marks: [mark],
        typeLabel,
        sizeLabel,
        widthFeet,
        heightFeet,
        areaEachSqFt: areaSqFt,
        finishLabel,
        colorHex,
      });
    }

    // Group totals by base element type (e.g. Window, Door, Balcony, Cladding panel)
    const baseTypeName = getElementDefinition(el.kind).name;
    const existingType = typeTotalsMap.get(el.kind);
    if (existingType) {
      existingType.qty += 1;
      existingType.totalAreaSqFt += areaSqFt;
    } else {
      typeTotalsMap.set(el.kind, {
        kind: el.kind,
        kindOrder: currentKindOrder,
        typeLabel: baseTypeName,
        qty: 1,
        totalAreaSqFt: areaSqFt,
      });
    }

    // Group totals by finish / material
    const existingFinish = finishTotalsMap.get(finishLabel);
    if (existingFinish) {
      existingFinish.qty += 1;
      existingFinish.totalAreaSqFt += areaSqFt;
    } else {
      finishTotalsMap.set(finishLabel, {
        finishLabel,
        colorHex,
        qty: 1,
        totalAreaSqFt: areaSqFt,
      });
    }
  }

  const rows: BoqScheduleRow[] = Array.from(groupMap.values())
    .sort((a, b) => {
      if (a.kindOrder !== b.kindOrder) return a.kindOrder - b.kindOrder;
      return a.firstMarkNum - b.firstMarkNum;
    })
    .map((group) => ({
      kind: group.kind,
      marks: group.marks,
      marksLabel: group.marks.join(', '),
      typeLabel: group.typeLabel,
      sizeLabel: group.sizeLabel,
      qty: group.marks.length,
      widthFeet: group.widthFeet,
      heightFeet: group.heightFeet,
      areaEachSqFt: group.areaEachSqFt,
      totalAreaSqFt: group.areaEachSqFt * group.marks.length,
      finishLabel: group.finishLabel,
      colorHex: group.colorHex,
    }));

  const totalsByType: BoqTypeTotal[] = Array.from(typeTotalsMap.values())
    .sort((a, b) => b.totalAreaSqFt - a.totalAreaSqFt || a.kindOrder - b.kindOrder)
    .map(({ kind, typeLabel, qty, totalAreaSqFt: area }) => ({
      kind,
      typeLabel,
      qty,
      totalAreaSqFt: area,
    }));

  const totalsByFinish: BoqFinishTotal[] = Array.from(finishTotalsMap.values()).sort(
    (a, b) =>
      b.totalAreaSqFt - a.totalAreaSqFt ||
      a.finishLabel.localeCompare(b.finishLabel)
  );

  const merged = mergeSlabTotals(totalsByType, totalsByFinish);
  return { rows: [...rows, ...slabRows], totalsByType: merged.typeList, totalsByFinish: merged.finishList, totalQty: ordered.length + slabRows.length, totalAreaSqFt: totalAreaSqFt + slabRows.reduce((a,r)=>a+r.totalAreaSqFt,0) };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsvLine(cells: readonly (string | number)[]): string {
  return cells.map(escapeCsvCell).join(',');
}

/**
 * Generates an RFC-4180 CSV string with columns:
 * Mark, Type, Size, Qty, Area each (sq ft), Total area (sq ft), Finish
 * plus grouped totals by element type and by finish/material.
 */
export function buildBoqCsvContent(summary: BoqSummary): string {
  const lines: string[] = [
    toCsvLine([
      'Mark',
      'Type',
      'Size',
      'Qty',
      'Area each (sq ft)',
      'Total area (sq ft)',
      'Finish',
    ]),
  ];

  for (const row of summary.rows) {
    lines.push(
      toCsvLine([
        row.marksLabel,
        row.typeLabel,
        row.sizeLabel,
        row.qty,
        formatSqFt(row.areaEachSqFt),
        formatSqFt(row.totalAreaSqFt),
        row.finishLabel,
      ])
    );
  }

  lines.push(
    toCsvLine([
      'TOTAL',
      'All Placed Elements',
      '',
      summary.totalQty,
      '',
      formatSqFt(summary.totalAreaSqFt),
      '',
    ])
  );

  if (summary.totalsByType.length > 0) {
    lines.push('');
    lines.push(
      toCsvLine([
        'TOTALS BY TYPE',
        'Element Type',
        '',
        'Qty',
        '',
        'Total area (sq ft)',
        '',
      ])
    );
    for (const item of summary.totalsByType) {
      lines.push(
        toCsvLine([
          '',
          item.typeLabel,
          '',
          item.qty,
          '',
          formatSqFt(item.totalAreaSqFt),
          '',
        ])
      );
    }
  }

  if (summary.totalsByFinish.length > 0) {
    lines.push('');
    lines.push(
      toCsvLine([
        'TOTALS BY FINISH',
        'Finish / Material',
        '',
        'Qty',
        '',
        'Total area (sq ft)',
        '',
      ])
    );
    for (const item of summary.totalsByFinish) {
      lines.push(
        toCsvLine([
          '',
          item.finishLabel,
          '',
          item.qty,
          '',
          formatSqFt(item.totalAreaSqFt),
          '',
        ])
      );
    }
  }

  return lines.join('\r\n');
}

/**
 * Downloads the Bill of Quantities as a UTF-8 CSV file.
 */
export function exportBoqToCsv(summary: BoqSummary, filename: string): void {
  const csv = buildBoqCsvContent(summary);
  // Prepend UTF-8 BOM so spreadsheet software preserves the × symbol cleanly
  const blob = new Blob([`\uFEFF${csv}`], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);

  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
