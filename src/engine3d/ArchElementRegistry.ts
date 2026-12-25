import * as THREE from 'three';
import {
  ELEMENT_CATEGORY_BY_KIND,
  type ElementKind,
  type FacadeElement,
  clampRecessDepthInches,
  getDefaultRecessDepthInches,
  supportsRecessKind,
} from '../lib/elements';
import {
  type BuildCtx,
  FRAME_COLOR,
  IN,
  addObj,
  box,
  elementGroupName,
  faceZFor,
  flatMat,
  floorColorAt,
  isHoled,
  shadeHex,
  texturedMat,
} from './archGeometryKernel';
import {
  buildBalcony,
  buildCladding,
  buildCurtainInterior,
  buildDeepRevealWindow,
  buildDoor,
  buildRailing,
  buildWindow,
} from './builders/CoreArchBuilders';
import {
  buildCornerVilla,
  buildDepth30Element,
  buildExtra,
  buildGateCompound,
  buildHeroBatch1Element,
  buildHeroBatch2Element,
  buildPlantElement,
  buildReelElement,
  buildRef9Element,
  buildRoofElement,
  buildStructural,
  recessOutline,
  recessShapeKind,
} from './builders/ExtendedArchBuilders';

export type ElementBuilder = (ctx: BuildCtx, el: FacadeElement) => void;

/**
 * Explicit parity audit marker: all 296 ElementKind values route to their
 * dedicated parametric 3D builders with zero simplified fallbacks.
 */
export const SIMPLIFIED_ELEMENT_KINDS: readonly ElementKind[] = [];

/**
 * Exhaustive 296-kind 3D builder registry.
 * Typed as Record<ElementKind, ElementBuilder> so adding any new ElementKind
 * to src/lib/elements.ts without a 3D builder fails `tsc --noEmit`.
 */
export const ELEMENT_3D_BUILDERS: Record<ElementKind, ElementBuilder> = {
  // Hero Batch 2 (5)
  'arched-portal-compound-gate': buildHeroBatch2Element,
  'cascading-balcony-planter': buildHeroBatch2Element,
  'pill-arch-stone-window': buildHeroBatch2Element,
  'perspective-driveway-apron': buildHeroBatch2Element,
  'architectural-sheet-frame': buildHeroBatch2Element,

  // Hero Batch 1 (5)
  'staircase-interior-glazing': buildHeroBatch1Element,
  'timber-oculus-slat-screen': buildHeroBatch1Element,
  'angled-bifold-shutters': buildHeroBatch1Element,
  'curved-rcc-c-frame': buildHeroBatch1Element,
  'interlocking-l-frame-band': buildHeroBatch1Element,

  // Windows (29)
  window: buildWindow,
  'toilet-vent': buildWindow,
  'box-bay-window': buildWindow,
  'corner-l-window': buildWindow,
  'staircase-glazing': buildWindow,
  'louvered-ventilator': buildWindow,
  'triple-casement-window': buildWindow,
  'four-track-sliding-window': buildWindow,
  'arched-window': buildWindow,
  'round-window': buildWindow,
  'slit-window': buildWindow,
  'french-window': buildWindow,
  'stone-frame-window': buildWindow,
  'grille-window': buildWindow,
  'ventilator-block': buildWindow,
  'awning-window': buildWindow,
  'fixed-picture-window': buildWindow,
  'casement-transom-window': buildWindow,
  'ribbon-strip-window': buildWindow,
  'projected-stone-sill-window': buildWindow,
  'hopper-window': buildWindow,
  'tilt-and-turn-window': buildWindow,
  'oriel-window': buildWindow,
  'clerestory-window': buildWindow,
  'square-bay-window': buildWindow,
  'corner-window-wrap': buildWindow,
  'skylight-window': buildWindow,
  'louvered-top-window': buildWindow,
  'deep-reveal-window': buildDeepRevealWindow,

  // Doors (23)
  door: buildDoor,
  'rolling-shutter': buildDoor,
  'royal-teak-door': buildDoor,
  'double-foyer-entrance': buildDoor,
  'balcony-glass-slider': buildDoor,
  'glass-panel-door': buildDoor,
  'french-door': buildDoor,
  'door-with-sidelights': buildDoor,
  'door-with-steps': buildDoor,
  'sectional-garage-door': buildDoor,
  'dutch-door': buildDoor,
  'flush-grooved-door': buildDoor,
  'steel-security-door': buildDoor,
  'louvered-door': buildDoor,
  'arched-top-door': buildDoor,
  'pivot-door': buildDoor,
  'bi-fold-door': buildDoor,
  'pocket-sliding-door': buildDoor,
  'six-panel-door': buildDoor,
  'vision-slit-door': buildDoor,
  'carved-teak-door': buildDoor,
  'glass-pivot-door': buildDoor,
  'arched-double-door': buildDoor,

  // Gates & Compound (24)
  'main-gate': buildGateCompound,
  'wicket-gate': buildGateCompound,
  'compound-wall': buildGateCompound,
  'gate-pillar': buildGateCompound,
  'gate-transom-grille': buildGateCompound,
  'ms-wood-sliding-gate': buildGateCompound,
  'royal-double-swing-gate': buildGateCompound,
  'pedestrian-wicket-gate': buildGateCompound,
  'compound-wall-panel': buildGateCompound,
  'gate-pillar-led-lamp': buildGateCompound,
  'bi-fold-gate': buildGateCompound,
  'sliding-gate': buildGateCompound,
  'double-swing-gate': buildGateCompound,
  'laser-cut-jaali-gate': buildGateCompound,
  'wooden-plank-gate': buildGateCompound,
  'corrugated-sheet-gate': buildGateCompound,
  'telescopic-sliding-gate': buildGateCompound,
  'arched-top-gate': buildGateCompound,
  'picket-gate': buildGateCompound,
  'mesh-gate': buildGateCompound,
  'cantilever-gate': buildGateCompound,
  'garden-gate': buildGateCompound,
  'ms-designer-gate': buildGateCompound,
  'wood-steel-combo-gate': buildGateCompound,

  // Balconies (21)
  balcony: buildBalcony,
  'cantilever-balcony': buildBalcony,
  'juliet-balcony': buildBalcony,
  'planter-edge-balcony': buildBalcony,
  'corner-balcony': buildBalcony,
  'pergola-top-balcony': buildBalcony,
  'curved-balcony': buildBalcony,
  'privacy-screen-balcony': buildBalcony,
  'double-height-balcony': buildBalcony,
  'bay-balcony': buildBalcony,
  'ac-ledge-balcony': buildBalcony,
  'recessed-balcony': buildBalcony,
  'jaali-front-balcony': buildBalcony,
  'terrace-balcony': buildBalcony,
  'pergola-planter-balcony': buildBalcony,
  'storage-box-balcony': buildBalcony,
  'swing-balcony': buildBalcony,
  'bar-counter-balcony': buildBalcony,
  'french-door-balcony': buildBalcony,
  'hanging-planter-balcony': buildBalcony,
  'glass-corner-balcony': buildBalcony,

  // Railings & Parapet (19)
  'ms-vertical-railing': buildRailing,
  'ms-horizontal-railing': buildRailing,
  'cnc-jaali-rail': buildRailing,
  'ss-pipe-railing': buildRailing,
  'frameless-glass-railing': buildRailing,
  'stone-baluster-railing': buildRailing,
  'wooden-slat-railing': buildRailing,
  'ms-square-tube-railing': buildRailing,
  'wire-rope-railing': buildRailing,
  'perforated-sheet-railing': buildRailing,
  'diagonal-cross-railing': buildRailing,
  'glass-handrail-railing': buildRailing,
  'cast-iron-ornate-railing': buildRailing,
  'wood-ms-hybrid-railing': buildRailing,
  'glass-posts-railing': buildRailing,
  'ms-flat-bar-railing': buildRailing,
  'chain-link-railing': buildRailing,
  'bamboo-railing': buildRailing,
  'terracotta-jaali-railing': buildRailing,

  // Cladding & Panels (34)
  'cladding-panel': buildCladding,
  'jaali-screen': buildCladding,
  'decorative-panel': buildCladding,
  'leaf-jaali-screen': buildCladding,
  'hpl-wood-plank-wall': buildCladding,
  'travertine-stone-panel': buildCladding,
  'exposed-brick-panel': buildCladding,
  'random-rubble-stone-panel': buildCladding,
  'wpc-wood-panel': buildCladding,
  'acp-panel': buildCladding,
  'cement-texture-panel': buildCladding,
  'vertical-groove-panel': buildCladding,
  'horizontal-slat-panel': buildCladding,
  'tile-cladding-panel': buildCladding,
  'terracotta-panel': buildCladding,
  'metal-mesh-panel': buildCladding,
  'fluted-stone-panel': buildCladding,
  'stacked-stone-panel': buildCladding,
  'brick-jaali-panel': buildCladding,
  'marble-panel': buildCladding,
  'granite-panel': buildCladding,
  'horizontal-groove': buildCladding,
  'thin-lines': buildCladding,
  'slim-strip': buildCladding,
  'parallel-strips': buildCladding,
  'slotted-accent-strip': buildCladding,
  'sandstone-panel': buildCladding,
  'kota-stone-panel': buildCladding,
  'laminate-panel': buildCladding,
  'concrete-board-panel': buildCladding,
  'shingle-panel': buildCladding,
  'sandstone-jaali-panel': buildCladding,
  'diamond-jaali-panel': buildCladding,
  'wood-plank-cladding': buildCladding,

  // Roof & Terrace (19)
  'staircase-mumty': buildRoofElement,
  'overhead-water-tank': buildRoofElement,
  'roof-pergola-canopy': buildRoofElement,
  'staircase-mumty-room': buildRoofElement,
  'overhead-water-tank-stand': buildRoofElement,
  'sloped-tile-roof': buildRoofElement,
  'lift-headroom': buildRoofElement,
  skylight: buildRoofElement,
  'solar-panel': buildRoofElement,
  'gable-roof-section': buildRoofElement,
  'hip-roof-section': buildRoofElement,
  'roof-terrace-planter': buildRoofElement,
  'solar-water-heater': buildRoofElement,
  'roof-access-hatch': buildRoofElement,
  chimney: buildRoofElement,
  'roof-vent': buildRoofElement,
  'terrace-shade-sail': buildRoofElement,
  'roof-garden-bed': buildRoofElement,
  'terrace-pergola-roof': buildRoofElement,

  // Structural & Projections (27)
  'horizontal-band': buildStructural,
  cornice: buildStructural,
  'vertical-fin': buildStructural,
  'decorative-rafters': buildStructural,
  pergola: buildStructural,
  'plinth-steps': buildStructural,
  'square-column': buildStructural,
  'round-column': buildStructural,
  arch: buildStructural,
  'drop-wall': buildStructural,
  'wall-base-mass': buildStructural,
  'c-channel-box-band': buildStructural,
  'cantilever-slab-leds': buildStructural,
  'vertical-ms-louver-fins': buildStructural,
  'sunshade-chajja': buildStructural,
  'beam-projection': buildStructural,
  pilaster: buildStructural,
  'column-capital': buildStructural,
  'plinth-band': buildStructural,
  'corner-pillar-groove': buildStructural,
  'cantilever-slab-projection': buildStructural,
  'drop-beam': buildStructural,
  'architrave-band': buildStructural,
  'stone-quoin-corner': buildStructural,
  'continuous-lintel-band': buildStructural,
  'corner-column-cladding': buildStructural,
  'stepped-parapet-band': buildStructural,

  // Extras (22)
  'wall-light': buildExtra,
  'up-down-light': buildExtra,
  'concealed-light': buildExtra,
  'balcony-ceiling-light': buildExtra,
  'nameplate-plaque': buildExtra,
  'planter-box': buildExtra,
  'exhaust-fan': buildExtra,
  'ac-outdoor-unit': buildExtra,
  'cctv-camera': buildExtra,
  'letter-box': buildExtra,
  'rainwater-pipe': buildExtra,
  'guard-room': buildExtra,
  'car-porch': buildExtra,
  'parking-shed': buildExtra,
  'ac-grill-enclosure': buildExtra,
  'electrical-meter-box': buildExtra,
  'bicycle-stand': buildExtra,
  'outdoor-bench': buildExtra,
  'dustbin-enclosure': buildExtra,
  'clothes-drying-stand': buildExtra,
  'house-number-plaque': buildExtra,
  'wall-mounted-planter': buildExtra,

  // Corner Villa Pack (16)
  'sloped-canopy-roof': buildCornerVilla,
  'corner-wrap-balcony': buildCornerVilla,
  'stone-pillar-band': buildCornerVilla,
  'hanging-planter': buildCornerVilla,
  'planter-bed': buildCornerVilla,
  'tropical-plant': buildCornerVilla,
  'lawn-strip': buildCornerVilla,
  'road-curb': buildCornerVilla,
  'landscape-tree': buildCornerVilla,
  'bollard-light': buildCornerVilla,
  'entrance-steps': buildCornerVilla,
  corbel: buildCornerVilla,
  'corbel-row': buildCornerVilla,
  'dentil-cornice': buildCornerVilla,
  'cove-cornice': buildCornerVilla,
  'external-staircase': buildCornerVilla,

  // Reel Pack (8)
  'wood-slat-slit-screen': buildReelElement,
  'recessed-balcony-wood-soffit': buildReelElement,
  'stone-gate-pillar-planter': buildReelElement,
  'charcoal-grid-panel': buildReelElement,
  'frame-box-balcony': buildReelElement,
  'entrance-wood-sconce-panel': buildReelElement,
  'terrace-glass-planter-railing': buildReelElement,
  'vertical-bar-compound-gate': buildReelElement,

  // Curtains & Parametric Plants (5)
  'curtain-interior': buildCurtainInterior,
  'neem-tree': buildPlantElement,
  'palm-tree': buildPlantElement,
  bougainvillea: buildPlantElement,
  'shrub-plant': buildPlantElement,

  // Ref-9 Pack (9)
  'cantilever-soffit-slab': buildRef9Element,
  'side-return-wall': buildRef9Element,
  'perforated-metal-screen': buildRef9Element,
  'rounded-frame-balcony': buildRef9Element,
  'arched-soffit-balcony': buildRef9Element,
  'timber-louver-shutters': buildRef9Element,
  'geometric-laser-screen': buildRef9Element,
  'car-silhouette': buildRef9Element,
  'scale-figure': buildRef9Element,

  // Depth-30 Architectural Pack (30)
  'jharokha-balcony': buildDepth30Element,
  'deep-verandah-colonnade': buildDepth30Element,
  'eggcrate-brise-soleil': buildDepth30Element,
  'angled-fin-array': buildDepth30Element,
  'void-cube-frame': buildDepth30Element,
  'offset-stacked-box': buildDepth30Element,
  'glass-penthouse-box': buildDepth30Element,
  'chhatri-pavilion': buildDepth30Element,
  'barrel-vault-roof': buildDepth30Element,
  'dormer-window': buildDepth30Element,
  'octagonal-turret': buildDepth30Element,
  'double-skin-brick-screen': buildDepth30Element,
  'mashrabiya-screen-box': buildDepth30Element,
  'pooja-niche': buildDepth30Element,
  'tulsi-vrindavan': buildDepth30Element,
  'otta-sitout-platform': buildDepth30Element,
  'torana-gateway-arch': buildDepth30Element,
  'paving-apron': buildDepth30Element,
  'rangoli-threshold': buildDepth30Element,
  'overhanging-branch-frame': buildDepth30Element,
  'neighbour-silhouettes': buildDepth30Element,
  'dappled-tree-shadow': buildDepth30Element,
  'scooter-silhouette': buildDepth30Element,
  'open-casement-shutter': buildDepth30Element,
  'safety-grill-box': buildDepth30Element,
  'retractable-fabric-awning': buildDepth30Element,
  'shopfront-signboard': buildDepth30Element,
  'utility-louver-tower': buildDepth30Element,
  'glass-lift-tower': buildDepth30Element,
  'window-seat-box': buildDepth30Element,
};

// ---------------------------------------------------------------------------
// Shape-Matched Projecting Recess Box (Doors & Non-Holed Openings)
// ---------------------------------------------------------------------------

const RECESS_BOX_SKIP = new Set<string>([
  'pill-arch-stone-window',
  'box-bay-window',
  'square-bay-window',
  'oriel-window',
  'corner-l-window',
  'corner-window-wrap',
  'skylight-window',
  'deep-reveal-window',
  'juliet-balcony',
  'ac-outdoor-unit',
  'outdoor-bench',
  'entrance-steps',
  'entrance-wood-sconce-panel',
  'balcony',
  'cantilever-balcony',
  'planter-edge-balcony',
  'corner-balcony',
  'pergola-top-balcony',
  'curved-balcony',
  'privacy-screen-balcony',
  'double-height-balcony',
  'bay-balcony',
  'ac-ledge-balcony',
  'recessed-balcony',
  'jaali-front-balcony',
  'terrace-balcony',
  'pergola-planter-balcony',
  'storage-box-balcony',
  'swing-balcony',
  'bar-counter-balcony',
  'french-door-balcony',
  'hanging-planter-balcony',
  'glass-corner-balcony',
  'frame-box-balcony',
  'recessed-balcony-wood-soffit',
  'rounded-frame-balcony',
  'arched-soffit-balcony',
  'corner-wrap-balcony',
  'jharokha-balcony',
]);

export function buildRecessBox(ctx: BuildCtx, el: FacadeElement): void {
  if (!supportsRecessKind(el.kind) || RECESS_BOX_SKIP.has(String(el.kind))) return;
  if (ELEMENT_CATEGORY_BY_KIND[el.kind] === 'windows' && isHoled(ctx, el)) return;

  const depthIn = clampRecessDepthInches(
    el.recessDepthInches ?? getDefaultRecessDepthInches(el.kind)
  );
  if (depthIn <= 0) return;

  const D = faceZFor(ctx, el);
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const depth = depthIn * IN;
  const t = 0.16;
  const wallHex = floorColorAt(ctx, y0 + h * 0.5);
  const baseWall = wallHex === '#FFFFFF' ? '#EFEAE0' : wallHex;
  const ret = flatMat(ctx, shadeHex(baseWall, 0.9), 0.9);
  const retDark = flatMat(ctx, shadeHex(baseWall, 0.82), 0.92);
  const wood = texturedMat(ctx, 'wood', '#8A5E38', Math.max(2, w), Math.max(1, depth), 0.68);
  const frame = flatMat(ctx, FRAME_COLOR, 0.36, 0.65);

  const shape = recessShapeKind(String(el.kind));
  if (shape !== 'rect') {
    const inset = Math.min(w, h) * 0.09;
    const outer = recessOutline(shape, x0, y0, w, h);
    const innerPath = recessOutline(
      shape,
      x0 + inset,
      y0 + inset * 0.7,
      w - inset * 2,
      h - inset * 1.4
    );
    outer.holes.push(new THREE.Path(innerPath.getPoints(24)));
    const tunnel = new THREE.Mesh(
      new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false, curveSegments: 16 }),
      retDark
    );
    tunnel.position.z = D;
    tunnel.name = 'RecessTunnelCurved';
    tunnel.castShadow = true;
    tunnel.receiveShadow = true;
    addObj(ctx, tunnel);

    const ring = recessOutline(shape, x0, y0, w, h);
    ring.holes.push(
      new THREE.Path(
        recessOutline(shape, x0 + 0.09, y0 + 0.09, w - 0.18, h - 0.18).getPoints(24)
      )
    );
    const front = new THREE.Mesh(
      new THREE.ExtrudeGeometry(ring, { depth: 0.1, bevelEnabled: false, curveSegments: 16 }),
      frame
    );
    front.position.z = D + depth;
    front.name = 'RecessFrontFrameCurved';
    addObj(ctx, front);
    return;
  }

  box(ctx, ret, x0 - t, y0, D, t, h, depth, { name: 'RecessReturnL' });
  box(ctx, retDark, x0 + w, y0, D, t, h, depth, { name: 'RecessReturnR' });
  box(ctx, wood, x0 - t, y0 + h, D, w + t * 2, t, depth, { name: 'RecessSoffit' });
  box(ctx, retDark, x0 - t, y0 - t, D, w + t * 2, t, depth, { name: 'RecessFloor' });

  const fz = D + depth;
  box(ctx, frame, x0 - t, y0 + h, fz, w + t * 2, t * 1.4, 0.1, { name: 'RecessFrontTop' });
  box(ctx, frame, x0 - t, y0 - t * 1.4, fz, w + t * 2, t * 1.4, 0.1, { name: 'RecessFrontBottom' });
  box(ctx, frame, x0 - t * 1.4, y0, fz, t * 1.4, h, 0.1, { name: 'RecessFrontL' });
  box(ctx, frame, x0 + w, y0, fz, t * 1.4, h, 0.1, { name: 'RecessFrontR' });
}

// ---------------------------------------------------------------------------
// Per-Element Group Wrapper (Offsets, Roof Setback, Mirror & Vertical Flip)
// ---------------------------------------------------------------------------

const ROOF_TERRACE_EXTENTS_FT: Partial<Record<ElementKind, number>> = {
  'hip-roof-section': 4.9,
  'gable-roof-section': 2.9,
  'sloped-tile-roof': 2.86,
  'terrace-pergola-roof': 2.5,
  'roof-pergola-canopy': 2.5,
  'terrace-shade-sail': 3.4,
  'solar-panel': 2.8,
  'solar-water-heater': 2.5,
  'overhead-water-tank': 2.8,
  'overhead-water-tank-stand': 2.8,
  skylight: 2.8,
  chimney: 2.3,
  'roof-vent': 2.15,
  'roof-access-hatch': 3.04,
  'staircase-mumty': 3.2,
  'staircase-mumty-room': 3.2,
  'lift-headroom': 3.2,
  'roof-garden-bed': 2.49,
  'roof-terrace-planter': 2.49,
};

export function buildElement(ctx: BuildCtx, el: FacadeElement, index: number): void {
  const builder = ELEMENT_3D_BUILDERS[el.kind];
  if (!builder) {
    console.warn(`[FacadeStudio] No 3D builder registered for element kind "${el.kind}".`);
    return;
  }

  const prev = ctx.currentGroup;
  const g = new THREE.Group();
  g.name = elementGroupName(ctx, el, index);
  g.userData.elementId = el.id;
  g.userData.elementKind = el.kind;
  g.userData.elementSide = el.side ?? 'front';

  const cat = ELEMENT_CATEGORY_BY_KIND[el.kind];
  let offsetZ = 0;
  if (cat === 'roof-terrace') {
    offsetZ = -((ROOF_TERRACE_EXTENTS_FT[el.kind] ?? 3) + 0.75);
  } else if (cat === 'gates-compound' && ctx.side && ctx.side !== 'front') {
    offsetZ = 7.55;
  }
  g.position.z = offsetZ;
  if (cat === 'roof-terrace' && el.yInches >= ctx.model.parapetTopInches - 6) {
    g.position.y = -ctx.model.parapetHeightInches * IN;
  }

  (prev ?? ctx.group).add(g);
  ctx.currentGroup = g;
  try {
    builder(ctx, el);
    buildRecessBox(ctx, el);
  } finally {
    ctx.currentGroup = prev;
  }

  // Apply 2D mirror / vertical-flip cleanly around element centre
  if (el.mirrored || el.flippedVertical) {
    const cx = (el.xInches + el.widthInches / 2) * IN;
    const cy = (el.yInches + el.heightInches / 2) * IN;
    const baseY = g.position.y;
    g.scale.set(el.mirrored ? -1 : 1, el.flippedVertical ? -1 : 1, 1);
    g.position.set(
      el.mirrored ? cx * 2 : 0,
      el.flippedVertical ? cy * 2 + baseY : baseY,
      g.position.z
    );
  }
}