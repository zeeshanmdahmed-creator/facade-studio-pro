/**
 * Shared element schema + edge-projection QA (Stage 1 repo integration).
 *
 * One canonical, parametric description of every facade element kind,
 * derived from the existing data that already drives the app:
 *   - ELEMENT_LIBRARY / ELEMENT_CATEGORY_BY_KIND / getDefaultDepthForKind
 *     (src/lib/elements.ts)  -> bounds defaults, minimums, category, depth
 *   - MATERIAL_SWATCHES (src/lib/colors.ts) -> material class / finish
 *   - elementDepthFt tables that used to live only inside ThreeDPreview
 *     -> projection depth in feet (ThreeDPreview now delegates here, so
 *        the 3D scene and this QA check can never drift apart on depth)
 *
 * Edge-projection QA: `three-edge-projection` is unpublished on npm
 * (registry 404, unpublished 2025-10-28), so this module implements the
 * fallback: silhouette/crease edges via THREE.EdgesGeometry (25° crease
 * threshold, same as the Clay render sheet) on a parametric proxy solid
 * per element, orthographically projected to the front elevation plane,
 * then diffed against the element's 2D bounds. Mismatch tolerance is
 * ELEMENT_SCHEMA_QA_TOLERANCE_INCHES.
 *
 * Honest limit: the proxy is the parametric envelope (rect / arch /
 * circle / triangle / open-frame / organic), NOT the full sub-part
 * geometry ThreeDPreview builds (mullions, sills, railing posts...).
 * A pass therefore proves "2D bounds == parametric 3D envelope under
 * ortho projection", not pixel-exact 2D = 3D. Open/organic silhouettes
 * (railings, jaali, plants) are reported as warnings: their bounds are
 * checked, their see-through holes still need a visual check.
 *
 * three is loaded with a dynamic import inside the QA runner so the 2D
 * shell never pays for Three.js just to show the schema.
 */
import {
  ELEMENT_CATEGORY_BY_KIND,
  MAX_REVEAL_DEPTH_INCHES,
  MIN_REVEAL_DEPTH_INCHES,
  type CurtainStyle,
  type ElementCategoryId,
  type ElementKind,
  type FacadeElement,
  type FacadeSide,
  getDefaultDepthForKind,
  getElementDefinition,
  isValidCurtainStyle,
  supportsCurtainKind,
  clampRecessDepthInches,
  getDefaultRecessDepthInches,
  supportsRecessKind,
  supportsRevealKind,
  getMaxElevationTopInches,
  isCompoundElementKind,
  isRoofElementKind,
} from './elements';
import {
  type MaterialSwatchId,
  getMaterialSwatchById,
  isValidMaterialSwatchId,
} from './colors';
import type { ElevationModel } from './elevation';

export const ELEMENT_SCHEMA_VERSION = 'stage5-element-upgrades-v1';
/** Max allowed |projected edge bounds − 2D bounds| per side, inches. */
export const ELEMENT_SCHEMA_QA_TOLERANCE_INCHES = 0.5;
/** Crease angle for EdgesGeometry — matches ThreeDPreview Clay edges. */
export const ELEMENT_SCHEMA_EDGE_CREASE_DEGREES = 25;

export type ElementSilhouette =
  | 'rect'
  | 'arch'
  | 'circle'
  | 'triangle'
  | 'open'
  | 'organic';

export type ElementMaterialClass =
  | 'glass'
  | 'wood'
  | 'stone'
  | 'brick'
  | 'metal'
  | 'paint'
  | 'plant'
  | 'concrete'
  | 'fabric'
  | 'mixed';

export interface ElementBounds {
  xInches: number;
  yInches: number;
  widthInches: number;
  heightInches: number;
  rightInches: number;
  topInches: number;
  centerXInches: number;
  centerYInches: number;
  areaSqInches: number;
}

export interface ElementSchema {
  version: typeof ELEMENT_SCHEMA_VERSION;
  kind: ElementKind;
  name: string;
  category: ElementCategoryId;
  side: FacadeSide;
  bounds: ElementBounds;
  /** Library defaults / minimums for this kind (parametric bounds). */
  defaultWidthInches: number | 'full';
  defaultHeightInches: number;
  minWidthInches: number;
  minHeightInches: number;
  defaultSillInches: number;
  silhouette: ElementSilhouette;
  /** Estimated solid fraction of the 2D bounds (1 = solid rect). */
  fillRatio: number;
  materialClass: ElementMaterialClass;
  materialFinish?: MaterialSwatchId;
  color: string;
  /** 2.5D depth-shadow strength actually in effect (0–100). */
  depthShadow: number;
  /** Push-pull projection from the wall face, inches. */
  projectionInches: number;
  /** Projection depth used by the 3D scene, feet. */
  depthFt: number;
  isRoof: boolean;
  isCompound: boolean;
  divisions?: number;
  /** Stage 5 curtain treatment (curtain-interior / deep-reveal-window). */
  curtainStyle?: CurtainStyle;
  /** Stage 5 reveal depth inches, wall face to glass (deep-reveal-window). */
  revealDepthInches?: number;
  /** Recess-box depth inches, front plane to back wall (v17.6). */
  recessDepthInches?: number;
}

/* ------------------------------------------------------------------ */
/* Depth: canonical copy of the tables ThreeDPreview used privately.  */
/* ------------------------------------------------------------------ */

const CORNER_DEPTHS_FT: Partial<Record<ElementKind, number>> = {
  'sloped-canopy-roof': 6.5,
  'corner-wrap-balcony': 4.5,
  'stone-pillar-band': 1.35,
  'hanging-planter': 1,
  'planter-bed': 2.3,
  'tropical-plant': 1,
  'lawn-strip': 6,
  'road-curb': 6.4,
  'landscape-tree': 2,
  'neem-tree': 3,
  'palm-tree': 3,
  bougainvillea: 1.2,
  'shrub-plant': 1.2,
  'bollard-light': 0.7,
  'entrance-steps': 3.4,
  corbel: 1.6,
  'corbel-row': 1.62,
  'dentil-cornice': 1.34,
  'cove-cornice': 1.3,
};

const KIND_DEPTHS_FT: Partial<Record<ElementKind, number>> = {
  'staircase-interior-glazing': 0.85,
  'timber-oculus-slat-screen': 0.65,
  'angled-bifold-shutters': 1.15,
  'curved-rcc-c-frame': 2.8,
  'interlocking-l-frame-band': 2.6,
  'arched-portal-compound-gate': 1.8,
  'cascading-balcony-planter': 1.35,
  'pill-arch-stone-window': 1.1,
  'perspective-driveway-apron': 6.5,
  'architectural-sheet-frame': 0.05,
  'tpl-balcony-glass-rail': 3.6,
  'tpl-balcony-ms-rail': 3.6,
  'tpl-balcony-recessed-niche': 3.6,
  'tpl-balcony-planter': 3.6,
  'tpl-balcony-pergola': 3.6,
  'tpl-balcony-curved': 3.6,
  'tpl-balcony-double-height': 3.6,
  'tpl-balcony-jaali-privacy': 3.6,
  'tpl-balcony-frame-box': 3.6,
  'tpl-balcony-terrace-swing': 3.6,
  'x-beam-wall-washer': 0.35,
  'voronoi-cnc-jali': 0.3,
  'circle-cutout-pilaster': 0.8,
  'slotted-ladder-pier': 0.8,
  'niche-bar-parapet': 0.75,
  't-post-glass-rail': 0.55,
  'scalloped-twin-arch-fascia': 0.9,
  'checkered-ramp-steps': 5.5,
  'tpl-balcony-navy-groove': 3.6,
  'tpl-balcony-ochre-voronoi': 3.6,
  'tpl-balcony-twin-arch': 3.6,
  'tpl-balcony-niche-bar': 3.6,
  'tpl-balcony-t-post-glass': 3.6,
  'tpl-balcony-slotted-pier': 3.6,
  // Stage 5: AC cabinet+brackets ~15.6" proud (was extras default 2.4");
  // curtain layer sits behind glass; deep-reveal glass 9" back.
  'ac-outdoor-unit': 1.3,
  'curtain-interior': 0.3,
  'deep-reveal-window': 0.75,
  'cantilever-soffit-slab': 3.2,
  'side-return-wall': 3.0,
  'perforated-metal-screen': 0.35,
  'rounded-frame-balcony': 3.4,
  'arched-soffit-balcony': 3.4,
  'timber-louver-shutters': 0.5,
  'geometric-laser-screen': 0.3,
  'car-silhouette': 4.5,
  'scale-figure': 0.8,
  'jharokha-balcony': 3.0,
  'deep-verandah-colonnade': 5.0,
  'eggcrate-brise-soleil': 1.5,
  'angled-fin-array': 1.2,
  'void-cube-frame': 3.0,
  'offset-stacked-box': 3.5,
  'glass-penthouse-box': 5.0,
  'chhatri-pavilion': 4.0,
  'barrel-vault-roof': 4.0,
  'dormer-window': 2.5,
  'octagonal-turret': 4.0,
  'double-skin-brick-screen': 1.2,
  'mashrabiya-screen-box': 2.0,
  'pooja-niche': 1.0,
  'tulsi-vrindavan': 2.0,
  'otta-sitout-platform': 4.0,
  'torana-gateway-arch': 2.0,
  'paving-apron': 6.0,
  'rangoli-threshold': 3.0,
  'overhanging-branch-frame': 2.0,
  'neighbour-silhouettes': 1.0,
  'dappled-tree-shadow': 0.1,
  'scooter-silhouette': 3.5,
  'open-casement-shutter': 2.0,
  'safety-grill-box': 1.5,
  'retractable-fabric-awning': 3.0,
  'shopfront-signboard': 2.0,
  'utility-louver-tower': 2.0,
  'glass-lift-tower': 4.0,
  'window-seat-box': 2.5,
  'sunshade-chajja': 1.96,
  'cantilever-slab-projection': 2.3,
  'cantilever-slab-leds': 2.3,
  pergola: 2.5,
  'plinth-steps': 2.85,
  'vertical-fin': 1.0,
  'wall-base-mass': 1.1,
  'c-channel-box-band': 1.2,
  'corner-pillar-groove': 1.34,
  'beam-projection': 1.25,
  'drop-beam': 1.25,
  'decorative-rafters': 1.15,
  'vertical-ms-louver-fins': 0.98,
  'gate-pillar': 1.4,
  'gate-pillar-led-lamp': 1.4,
  'compound-wall': 1.02,
  'compound-wall-panel': 1.02,
  'guard-room': 3.6,
  'car-porch': 7.5,
  'parking-shed': 7.5,
  'bicycle-stand': 1.92,
  'outdoor-bench': 1.92,
  'dustbin-enclosure': 1.92,
  'clothes-drying-stand': 1.92,
};

const BAY_WINDOW_KINDS: ReadonlySet<ElementKind> = new Set([
  'box-bay-window',
  'corner-l-window',
  'square-bay-window',
  'oriel-window',
  'corner-window-wrap',
]);

/**
 * Projection depth (feet) for an element — identical arithmetic to the
 * former private `elementDepthFt` in ThreeDPreview, which now calls this.
 */
export function elementDepthFt(el: FacadeElement): number {
  if (el.projectionInches !== undefined) {
    return Math.max(0.05, Math.min(12, el.projectionInches / 12));
  }
  if (CORNER_DEPTHS_FT[el.kind] !== undefined) {
    return CORNER_DEPTHS_FT[el.kind] as number;
  }
  if (KIND_DEPTHS_FT[el.kind] !== undefined) {
    return KIND_DEPTHS_FT[el.kind] as number;
  }
  const bonus = (el.depthShadow ?? 0) / 100;
  switch (ELEMENT_CATEGORY_BY_KIND[el.kind]) {
    case 'balconies':
      return 3 + bonus;
    case 'cladding-panels':
      return 0.48 + (bonus * 4) / 12;
    case 'structural-projections':
      return 0.5 + bonus * 0.5;
    case 'roof-terrace':
      return 2.5;
    case 'railings-parapet':
      return 0.48;
    case 'gates-compound':
      return 1.0;
    case 'extras':
      return 0.2;
    case 'windows':
      return BAY_WINDOW_KINDS.has(el.kind) ? 1.5 : 0.62 + bonus * 0.5;
    case 'doors':
      return 0.35 + bonus * 0.5;
    default:
      return 0.25;
  }
}

/* ------------------------------------------------------------------ */
/* Silhouette + material classification, derived from kind / swatch.  */
/* ------------------------------------------------------------------ */

export function elementSilhouette(kind: ElementKind): ElementSilhouette {
  const k = String(kind);
  if (k === 'round-window') return 'circle';
  if (/^(arch|arched-)/.test(k) || k === 'arched-double-door') return 'arch';
  if (/^(gable|hip)-roof|sloped-tile-roof/.test(k)) return 'triangle';
  if (/tropical-plant|landscape-tree|neem-tree|palm-tree|bougainvillea|shrub-plant/.test(k)) return 'organic';
  if (
    /railing|jaali|louver|grille|pergola|picket-gate|mesh-gate|vertical-bar|laser-cut|screen|chain-link|wire-rope/.test(
      k
    ) &&
    !/frame-box/.test(k) &&
    k !== 'balcony'
  ) {
    return 'open';
  }
  return 'rect';
}

function fillRatioFor(
  silhouette: ElementSilhouette,
  widthInches: number,
  heightInches: number
): number {
  switch (silhouette) {
    case 'rect':
      return 1;
    case 'circle': {
      const d = Math.min(widthInches, heightInches);
      return widthInches * heightInches > 0
        ? (Math.PI * (d / 2) ** 2) / (widthInches * heightInches)
        : 0;
    }
    case 'arch':
      return 0.92;
    case 'triangle':
      return 0.5;
    case 'open':
      return 0.18;
    case 'organic':
      return 0.65;
  }
}

export function elementMaterialClass(
  el: Pick<FacadeElement, 'kind' | 'materialFinish'>
): ElementMaterialClass {
  const swatch = el.materialFinish
    ? getMaterialSwatchById(el.materialFinish)
    : null;
  if (swatch) {
    switch (swatch.category) {
      case 'Glass':
        return 'glass';
      case 'Wood':
        return 'wood';
      case 'Stone':
        return 'stone';
      case 'Brick':
        return 'brick';
      case 'Paint':
        return 'paint';
      case 'Modern':
        return 'mixed';
    }
  }
  const k = String(el.kind);
  if (k === 'curtain-interior') return 'fabric';
  if (k === 'ac-outdoor-unit') return 'metal';
  if (/glass|glazing|window|skylight/.test(k)) return 'glass';
  if (/wood|teak|hpl|wpc|bamboo|laminate/.test(k)) return 'wood';
  if (/stone|travertine|marble|granite|sandstone|kota/.test(k)) return 'stone';
  if (/brick|terracotta/.test(k)) return 'brick';
  if (/ms-|ss-|metal|steel|iron|chain-link|wire-rope|acp|aluminium/.test(k)) {
    return 'metal';
  }
  if (/plant|tree|lawn|planter|garden/.test(k)) return 'plant';
  if (/concrete|cement|plinth|column|slab|beam|wall|panel|band/.test(k)) {
    return 'concrete';
  }
  return 'mixed';
}

/** Full parametric schema for one placed element. */
export function getElementSchema(el: FacadeElement): ElementSchema {
  const def = getElementDefinition(el.kind);
  const silhouette = elementSilhouette(el.kind);
  const depthFt = elementDepthFt(el);
  return {
    version: ELEMENT_SCHEMA_VERSION,
    kind: el.kind,
    name: def.name,
    category: ELEMENT_CATEGORY_BY_KIND[el.kind],
    side: el.side ?? 'front',
    bounds: {
      xInches: el.xInches,
      yInches: el.yInches,
      widthInches: el.widthInches,
      heightInches: el.heightInches,
      rightInches: el.xInches + el.widthInches,
      topInches: el.yInches + el.heightInches,
      centerXInches: el.xInches + el.widthInches / 2,
      centerYInches: el.yInches + el.heightInches / 2,
      areaSqInches: el.widthInches * el.heightInches,
    },
    defaultWidthInches: def.defaultWidthInches,
    defaultHeightInches: def.defaultHeightInches,
    minWidthInches: def.minWidthInches,
    minHeightInches: def.minHeightInches,
    defaultSillInches: def.defaultSillInches,
    silhouette,
    fillRatio: fillRatioFor(silhouette, el.widthInches, el.heightInches),
    materialClass: elementMaterialClass(el),
    materialFinish: el.materialFinish,
    color: el.color,
    depthShadow: el.depthShadow ?? getDefaultDepthForKind(el.kind),
    projectionInches: el.projectionInches ?? depthFt * 12,
    depthFt,
    isRoof: isRoofElementKind(el.kind),
    isCompound: isCompoundElementKind(el.kind),
    divisions: el.divisions,
    curtainStyle: supportsCurtainKind(el.kind) ? el.curtainStyle : undefined,
    revealDepthInches: supportsRevealKind(el.kind)
      ? el.revealDepthInches
      : undefined,
    recessDepthInches: supportsRecessKind(el.kind)
      ? clampRecessDepthInches(el.recessDepthInches ?? getDefaultRecessDepthInches(el.kind))
      : undefined,
  };
}

/* ------------------------------------------------------------------ */
/* Schema validation (no three needed).                               */
/* ------------------------------------------------------------------ */

export interface ElementSchemaIssue {
  severity: 'error' | 'warning';
  message: string;
}

export function validateElementSchema(
  el: FacadeElement,
  opts: { plotWidthInches?: number; model?: ElevationModel } = {}
): ElementSchemaIssue[] {
  const issues: ElementSchemaIssue[] = [];
  const schema = getElementSchema(el);
  const { bounds } = schema;
  if (!(bounds.widthInches > 0) || !(bounds.heightInches > 0)) {
    issues.push({ severity: 'error', message: 'non-positive size' });
  }
  if (bounds.widthInches < schema.minWidthInches) {
    issues.push({
      severity: 'warning',
      message: `width ${bounds.widthInches}" below library min ${schema.minWidthInches}"`,
    });
  }
  if (bounds.heightInches < schema.minHeightInches) {
    issues.push({
      severity: 'warning',
      message: `height ${bounds.heightInches}" below library min ${schema.minHeightInches}"`,
    });
  }
  if (bounds.xInches < 0 || bounds.yInches < 0) {
    issues.push({ severity: 'error', message: 'negative position' });
  }
  if (
    opts.plotWidthInches !== undefined &&
    bounds.rightInches > opts.plotWidthInches + ELEMENT_SCHEMA_QA_TOLERANCE_INCHES
  ) {
    issues.push({
      severity: 'error',
      message: `right edge ${bounds.rightInches}" beyond plot width ${opts.plotWidthInches}"`,
    });
  }
  if (opts.model) {
    const maxTop = getMaxElevationTopInches(opts.model, el.kind);
    if (bounds.topInches > maxTop + ELEMENT_SCHEMA_QA_TOLERANCE_INCHES) {
      issues.push({
        severity: 'error',
        message: `top ${bounds.topInches}" above max elevation ${maxTop}"`,
      });
    }
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(el.color)) {
    issues.push({ severity: 'error', message: `invalid hex colour ${el.color}` });
  }
  if (el.materialFinish !== undefined && !isValidMaterialSwatchId(el.materialFinish)) {
    issues.push({
      severity: 'error',
      message: `unknown materialFinish ${String(el.materialFinish)}`,
    });
  }
  if (
    el.depthShadow !== undefined &&
    (el.depthShadow < 0 || el.depthShadow > 100)
  ) {
    issues.push({
      severity: 'error',
      message: `depthShadow ${el.depthShadow} outside 0–100`,
    });
  }
  if (el.curtainStyle !== undefined && !isValidCurtainStyle(el.curtainStyle)) {
    issues.push({
      severity: 'error',
      message: `unknown curtainStyle ${String(el.curtainStyle)}`,
    });
  }
  if (
    el.revealDepthInches !== undefined &&
    (el.revealDepthInches < MIN_REVEAL_DEPTH_INCHES ||
      el.revealDepthInches > MAX_REVEAL_DEPTH_INCHES)
  ) {
    issues.push({
      severity: 'error',
      message: `revealDepthInches ${el.revealDepthInches} outside ${MIN_REVEAL_DEPTH_INCHES}–${MAX_REVEAL_DEPTH_INCHES}`,
    });
  }
  if (
    el.projectionInches !== undefined &&
    (el.projectionInches < 0 || el.projectionInches > 144)
  ) {
    issues.push({
      severity: 'error',
      message: `projectionInches ${el.projectionInches} outside 0–144`,
    });
  }
  return issues;
}

/* ------------------------------------------------------------------ */
/* Edge-projection QA (EdgesGeometry + ortho projection diff).        */
/* ------------------------------------------------------------------ */

export type EdgeQaStatus = 'pass' | 'warn' | 'fail';

export interface EdgeQaElementResult {
  id: string;
  kind: ElementKind;
  label: string;
  side: FacadeSide;
  silhouette: ElementSilhouette;
  materialClass: ElementMaterialClass;
  depthFt: number;
  /** Crease/silhouette edge segments extracted from the proxy solid. */
  edgeSegments: number;
  /** Ortho-projected edge bounds, inches, element-local origin. */
  projected: { minX: number; minY: number; maxX: number; maxY: number };
  /** Max |projected − 2D bounds| across the four sides, inches. */
  deltaInches: number;
  /**
   * Fraction of the 2D bounds perimeter actually touched by projected
   * edges (1 = rect envelope; ~0 = circle touching at points only).
   * Catches silhouettes whose bounds match but whose shape does not
   * fill the 2D rectangle.
   */
  edgeCoverage: number;
  status: EdgeQaStatus;
  issues: ElementSchemaIssue[];
}

export interface EdgeQaReport {
  version: typeof ELEMENT_SCHEMA_VERSION;
  toleranceInches: number;
  checked: number;
  passed: number;
  warned: number;
  failed: number;
  maxDeltaInches: number;
  totalEdgeSegments: number;
  /** Worst element by delta, for a one-line UI summary. */
  worst: EdgeQaElementResult | null;
  results: EdgeQaElementResult[];
}

type ThreeModule = typeof import('three');

function proxyGeometries(
  THREE: ThreeModule,
  schema: ElementSchema
): import('three').BufferGeometry[] {
  const w = Math.max(0.01, schema.bounds.widthInches);
  const h = Math.max(0.01, schema.bounds.heightInches);
  const d = Math.max(0.6, schema.depthFt * 12);
  const box = (bw: number, bh: number, cx: number, cy: number) => {
    const g = new THREE.BoxGeometry(bw, bh, d);
    g.translate(cx, cy, d / 2);
    return g;
  };
  switch (schema.silhouette) {
    case 'circle': {
      const r = Math.min(w, h) / 2;
      const g = new THREE.CylinderGeometry(r, r, d, 48);
      g.rotateX(Math.PI / 2);
      g.translate(w / 2, h / 2, d / 2);
      return [g];
    }
    case 'arch': {
      const r = Math.min(w / 2, h);
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(w, 0);
      shape.lineTo(w, h - r);
      shape.absellipse(w / 2, h - r, w / 2, r, 0, Math.PI, false, 0);
      shape.lineTo(0, 0);
      return [
        new THREE.ExtrudeGeometry(shape, {
          depth: d,
          bevelEnabled: false,
          curveSegments: 24,
        }),
      ];
    }
    case 'triangle': {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(w, 0);
      shape.lineTo(w / 2, h);
      shape.lineTo(0, 0);
      return [
        new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false }),
      ];
    }
    case 'organic': {
      const g = new THREE.SphereGeometry(1, 32, 20);
      g.scale(w / 2, h / 2, d / 2);
      g.translate(w / 2, h / 2, d / 2);
      return [g];
    }
    case 'open': {
      // Frame + vertical bars: bounds are exact, holes stay see-through.
      const t = Math.max(0.75, Math.min(2, w / 24, h / 24));
      const parts = [
        box(w, t, w / 2, t / 2),
        box(w, t, w / 2, h - t / 2),
        box(t, h, t / 2, h / 2),
        box(t, h, w - t / 2, h / 2),
      ];
      const bars = Math.max(
        1,
        Math.min(24, Math.round(w / 6) - 1)
      );
      for (let i = 1; i <= bars; i++) {
        parts.push(box(t, h - 2 * t, (w * i) / (bars + 1), h / 2));
      }
      return parts;
    }
    default:
      return [box(w, h, w / 2, h / 2)];
  }
}

/**
 * Run the edge-projection QA over a set of placed elements.
 * Orthographic front projection: projected (x, y) = geometry (x, y),
 * depth (z) collapses — exactly the Render Sheet ortho camera axis.
 */
export async function runEdgeProjectionQa(
  elements: readonly FacadeElement[],
  opts: {
    side?: FacadeSide;
    plotWidthInches?: number;
    model?: ElevationModel;
    toleranceInches?: number;
  } = {}
): Promise<EdgeQaReport> {
  const THREE = await import('three');
  const tolerance = opts.toleranceInches ?? ELEMENT_SCHEMA_QA_TOLERANCE_INCHES;
  const scoped = opts.side
    ? elements.filter((el) => (el.side ?? 'front') === opts.side)
    : [...elements];

  const results: EdgeQaElementResult[] = scoped.map((el) => {
    const schema = getElementSchema(el);
    const issues = validateElementSchema(el, opts);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let edgeSegments = 0;
    const segments: [number, number, number, number][] = [];
    for (const geom of proxyGeometries(THREE, schema)) {
      // Bounds from the geometry itself (organic/curved silhouettes have
      // few crease edges; edge vertices alone under-measure their extent).
      geom.computeBoundingBox();
      const bb = geom.boundingBox;
      if (bb) {
        minX = Math.min(minX, bb.min.x); minY = Math.min(minY, bb.min.y);
        maxX = Math.max(maxX, bb.max.x); maxY = Math.max(maxY, bb.max.y);
      }
      const edges = new THREE.EdgesGeometry(
        geom,
        ELEMENT_SCHEMA_EDGE_CREASE_DEGREES
      );
      const pos = edges.getAttribute('position');
      edgeSegments += pos.count / 2;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
      for (let i = 0; i + 1 < pos.count; i += 2) {
        segments.push([pos.getX(i), pos.getY(i), pos.getX(i + 1), pos.getY(i + 1)]);
      }
      edges.dispose();
      geom.dispose();
    }
    const w = schema.bounds.widthInches;
    const h = schema.bounds.heightInches;
    const deltaInches = Math.max(
      Math.abs(minX - 0),
      Math.abs(minY - 0),
      Math.abs(maxX - w),
      Math.abs(maxY - h)
    );
    // Perimeter coverage: projected segment length lying on each bound
    // line (within tolerance), capped per side at the side length.
    const on = (v: number, bound: number) => Math.abs(v - bound) <= tolerance;
    let covered = 0;
    for (const [x1, y1, x2, y2] of segments) {
      if (on(y1, 0) && on(y2, 0)) covered += Math.abs(x2 - x1);
      else if (on(y1, h) && on(y2, h)) covered += Math.abs(x2 - x1);
      else if (on(x1, 0) && on(x2, 0)) covered += Math.abs(y2 - y1);
      else if (on(x1, w) && on(x2, w)) covered += Math.abs(y2 - y1);
    }
    // Front + back faces both project onto the same bounds: halve.
    const edgeCoverage =
      w + h > 0 ? Math.min(1, covered / 2 / (2 * (w + h))) : 0;
    if (edgeCoverage < 0.5) {
      issues.push({
        severity: 'warning',
        message: `projected edges cover only ${Math.round(edgeCoverage * 100)}% of 2D bounds perimeter (${schema.silhouette} silhouette)`,
      });
    }
    if (schema.fillRatio < 0.6) {
      issues.push({
        severity: 'warning',
        message: `${schema.silhouette} silhouette fill ~${Math.round(schema.fillRatio * 100)}% — bounds checked, see-through holes need visual check`,
      });
    }
    const hasError = issues.some((i) => i.severity === 'error');
    const status: EdgeQaStatus =
      hasError || deltaInches > tolerance
        ? 'fail'
        : issues.length > 0
          ? 'warn'
          : 'pass';
    return {
      id: el.id,
      kind: el.kind,
      label: el.label,
      side: schema.side,
      silhouette: schema.silhouette,
      materialClass: schema.materialClass,
      depthFt: schema.depthFt,
      edgeSegments,
      projected: { minX, minY, maxX, maxY },
      deltaInches,
      edgeCoverage,
      status,
      issues,
    };
  });

  const worst =
    results.length === 0
      ? null
      : results.reduce((a, b) => (b.deltaInches > a.deltaInches ? b : a));
  return {
    version: ELEMENT_SCHEMA_VERSION,
    toleranceInches: tolerance,
    checked: results.length,
    passed: results.filter((r) => r.status === 'pass').length,
    warned: results.filter((r) => r.status === 'warn').length,
    failed: results.filter((r) => r.status === 'fail').length,
    maxDeltaInches: worst?.deltaInches ?? 0,
    totalEdgeSegments: results.reduce((s, r) => s + r.edgeSegments, 0),
    worst,
    results,
  };
}

/** One-line summary for the Render Sheet footer chip. */
export function formatEdgeQaSummary(report: EdgeQaReport): string {
  if (report.checked === 0) return 'Edge QA: no elements on this side';
  const verdict =
    report.failed > 0 ? 'FAIL' : report.warned > 0 ? 'WARN' : 'PASS';
  return (
    `Edge QA ${verdict} · ${report.checked} els · ` +
    `max Δ ${report.maxDeltaInches.toFixed(2)}" / tol ${report.toleranceInches}" · ` +
    `${report.passed}✓ ${report.warned}⚠ ${report.failed}✗`
  );
}
