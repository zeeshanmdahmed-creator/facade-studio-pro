
import { Minus, Plus, Sun, Trees } from 'lucide-react';
import {
  Fragment,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ARCH_SUN_SYNC_EVENT,
  ArchSunSettings,
  LightingMode2D,
  RENDER_FINISH_2D_MODES,
  RenderFinish2D,
  isRenderFinish2D,
  clampFacingDeg,
  clampLatitude,
  clampLongitude,
  clampShadowIntensity,
  clampSunAngle,
  clampTimeMinutes,
  getElementArchProfile,
  getFinishTokens,
  getLightingTokens,
  isForegroundLandscapeKind,
  isLightingFixtureKind,
  readStoredSunSettings,
  saveStoredSunSettings,
  getDepthPlaneStyle,
  isWave1PatternKind,
} from '../lib/archDepthEngine';
import {
  FACING_OPTIONS,
  SUN_CITIES,
  SUN_TIME_PRESETS,
  compassLabel,
  isValidISODate,
  realSunShadow,
} from '../lib/archSunCalc';
import {
  BACKGROUND_2D_OPTIONS,
  BACKGROUND_2D_SYNC_EVENT,
  Background2D,
  Background2DBackdrop,
  readStoredBackground2D,
  saveStoredBackground2D,
} from '../lib/background2d';
import {
  DEPTH_2D_SYNC_EVENT,
  DEPTH_FLAT_CSS,
  elementDepthOn,
  readStoredDepth2D,
  saveStoredDepth2D,
} from '../lib/depth2d';
import { elementPremiumOn, usePremiumLook } from '../lib/premiumLook';
import { PremiumWindowSvg } from './premiumWindowSvg';
import { PremiumElementOverlay } from './premiumAllSvg';
import { FINISH_2D_SYNC_EVENT } from '../lib/finish2d';
import {
  ArchEnvironmentBackdrop,
  ArchEnvironmentForeground,
} from '../lib/archEnvironmentSvg';
import {
  ArchSvgIdScope,
  archSvgUrl,
  ArchCalloutItem,
  ArchCalloutLayer,
  ArchElementDepthBackdrop,
  ArchElementDepthOverlay,
  ArchHumanScaleSilhouette,
  ArchLightingWashOverlay,
  ArchMaterialDefs,
  ArchPaperBackdrop,
  ArchTitleBlock,
} from '../lib/archMaterialsSvg';
import {
  ArchBalconyPlanterFoliage,
  ArchBougainvillea,
  ArchConcretePlanter,
  ArchForegroundEntranceSteps,
  ArchHangingPlanter,
  ArchNeemTree,
  ArchPalmTree,
  ArchOrnamentalGrass,
  ArchPottedPlant,
  ArchShrubPlant,
  ArchStonePillarPlanter,
  ArchWallMountedPlanter,
  ArchCascadingVines,
} from '../lib/archPlantsSvg';
import {
  DEFAULT_ELEMENT_COLOR,
  DEFAULT_WALL_COLOR,
  findMaterialSwatchByHex,
  getMaterialSwatchById,
  isDarkHex,
} from '../lib/colors';
import {
  DEFAULT_PARAPET_STYLE,
  DEFAULT_WALL_FINISH,
  DatumSettings,
  ElevationModel,
  FLOOR_TO_FLOOR_INCHES,
  PARAPET_INCHES,
  ParapetStyle,
  WallFinish,
  cutIntervalOnSide,
  elementInCutZone,
  findElementFloor,
  slabCutIntervalOnSide,
  formatDatumLevel,
  formatFeetToFeetInches,
  formatInches,
  getDefaultDatumSettings,
} from '../lib/elevation';
import {
  FacadeElement,
  clampElementPosition,
  getDefaultDepthForKind,
  getElementDefinition,
  getMaxElevationTopInches,
  isCompoundElementKind,
  snapInches,
  supportsMaterialTextureOverlay,
} from '../lib/elements';
import {
  LayerId,
  getElementLayer,
  isLayerHidden,
  isLayerLocked,
} from '../lib/layers';
import { marqueeSelectIds, expandGroupSelection } from '../lib/cadTools';
import { ElementDrawing } from './ElementDrawing';
import { DynamicOverlay } from './DynamicOverlay';
import { ParityOverlay2D } from './ParityOverlay2D';
import { arrayCopies } from '../lib/dynamicProps';
import {
  clampDynamicArray,
  getDynamicParams,
  getDynamicState,
  getDynamicValue,
  nextDynamicState,
  patchForDynamic,
} from '../lib/dynamicProps';
import { RecessBoxFrame, recessInset } from './archRecessSvg';
import {
  FloorMaterialAssignment,
  effectiveTileFt,
  getLibraryMaterial,
  getMaterialDataUrl,
} from '../lib/materialLibrary';
import { renderHeroElement, willRenderHeroElement } from './archHeroElements';
import { Parapet7Svg } from './archParapet7Svg';
import type { CustomCallout } from '../lib/storage';
import { isParapet7, ParapetColors } from '../lib/parapetDesigns';

export interface ElevationCanvasHandle {
  clientToElevation: (
    clientX: number,
    clientY: number
  ) => { insideCanvas: boolean; xInches: number; yInches: number };
  getSvgElement: () => SVGSVGElement | null;
}

interface ElevationCanvasProps {
  /** Which elevation is drawn (outside-v2: Left front corner at right edge). */
  side?: 'front' | 'left' | 'right' | 'rear';
  model: ElevationModel;
  parapetStyle: ParapetStyle;
  parapetColors?: ParapetColors;
  elements: FacadeElement[];
  floorColors: Record<number, string>;
  floorFinishes: Record<number, WallFinish>;
  /** Stage 8 Material Library assignment per floor (same texture as 3D). */
  floorMaterials?: Record<number, FloorMaterialAssignment>;
  selectedId: string | null;
  /** All selected element ids (multi-select). Defaults to [selectedId] when omitted. */
  selectedIds?: readonly string[];
  snapEnabled: boolean;
  datumSettings?: DatumSettings;
  compoundZoneEnabled?: boolean;
  dropPreview: Omit<FacadeElement, 'id'> | null;
  isDraggingRoofElement?: boolean;
  isDraggingCompoundElement?: boolean;
  /** Optional fixed SVG dimensions for deterministic offscreen sheet export */
  fixedSize?: { width: number; height: number };
  /** Optional fixed pixels-per-inch scale so Option A and Option B share the exact same scale on sheets */
  fixedPxPerInch?: number;
  /** Optional controlled 2D finish: Hand-Rendered (default) | Photoreal Daylight | SketchUp Clay | Watercolor Sheet | Warm Marker */
  renderFinish2D?: RenderFinish2D;
  /** Optional controlled scene visibility (planting trees, watercolor wash, scale figure) — 4-Side Sheet */
  showSceneOverride?: boolean;
  sunSettings?: ArchSunSettings;
  /** Optional toggle for Reference-2 style presentation callouts & title block */
  showPresentationCallouts?: boolean;
  /** Optional metadata displayed inside the architectural title block when labels are enabled */
  projectTitle?: string;
  authorName?: string;
  /** Rayon-style layers: hidden layers are not drawn, locked layers cannot be moved/edited */
  hiddenLayers?: LayerId[];
  lockedLayers?: LayerId[];
  /** Measure tool: when true, clicks on the canvas record measure points */
  measureMode?: boolean;
  measurePoints?: Array<{ x: number; y: number }>;
  onMeasurePoint?: (point: { x: number; y: number }) => void;
  /** Phase 5 interactive dot-leader callouts + draggable grid bubbles. */
  calloutMode?: boolean;
  customCallouts?: CustomCallout[];
  gridLinesInches?: number[];
  onAddCallout?: (c: Omit<CustomCallout, 'id' | 'side'>) => void;
  onUpdateCallout?: (id: string, patch: Partial<CustomCallout>, opts?: { skipHistory?: boolean }) => void;
  onDeleteCallout?: (id: string) => void;
  onUpdateGridLines?: (lines: number[], opts?: { skipHistory?: boolean }) => void;
  onSelectElement: (id: string | null, opts?: { shiftKey?: boolean }) => void;
  onMarqueeSelect?: (ids: string[], additive: boolean) => void;
  onSelectFloor: (floorIndex: number) => void;
  onBeginHistoryBatch?: () => void;
  onUpdateElement: (
    id: string,
    patch: Partial<FacadeElement>,
    options?: { skipHistory?: boolean }
  ) => void;
}

interface ViewportSize {
  width: number;
  height: number;
}

type ResizeCorner = 'nw' | 'ne' | 'sw' | 'se';

interface ActiveInteraction {
  mode: 'move' | 'resize' | 'dynamic';
  /** Dynamic-block grip being dragged (mode 'dynamic'). */
  grip?: 'stretch' | 'array';
  origValue?: number;
  elementId: string;
  corner?: ResizeCorner;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
  /** Origins of every selected element when a group drag starts (move mode). */
  groupOrig?: Array<{ id: string; x: number; y: number; w: number; h: number }>;
  startPxPerInch: number;
  hasMoved: boolean;
  historyRecorded: boolean;
}

const FINISH_STORAGE_KEY = 'facade-studio-2d-finish-v1';

function readStoredFinish2D(): RenderFinish2D {
  try {
    const val = window.localStorage.getItem(FINISH_STORAGE_KEY);
    if (isRenderFinish2D(val)) {
      return val;
    }
    // Legacy 'architectural-ink' stored value migrates to the Hand-Rendered default.
    if (val === 'architectural-ink') {
      return 'hand-rendered';
    }
  } catch {
    // ignore storage errors in private/offscreen contexts
  }
  return 'hand-rendered';
}

/**
 * Architectural 45-degree CAD dimension tick centered at (x, y).
 */
function ArchTick({
  x,
  y,
  size = 5,
  stroke = '#5C5245',
  strokeWidth = 1.5,
}: {
  x: number;
  y: number;
  size?: number;
  stroke?: string;
  strokeWidth?: number;
}) {
  return (
    <line
      x1={x - size}
      y1={y + size}
      x2={x + size}
      y2={y - size}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
    />
  );
}

/**
 * Picks a clean round architectural scale-bar length in feet so the graphical
 * bar always measures roughly 56px–120px on screen.
 */
function pickScaleBarFeet(pxPerFoot: number): number {
  const candidates = [2, 5, 10, 20, 25, 50];
  for (const ft of candidates) {
    const px = ft * pxPerFoot;
    if (px >= 56 && px <= 125) {
      return ft;
    }
  }
  return pxPerFoot > 25 ? 2 : 50;
}

/**
 * Renders upgraded botanical & terrace-railing elements with desaturated
 * architectural foliage (zero green ovals/blobs), delegating all other 236+
 * element kinds to ElementDrawing.
 */
export function renderUpgradedElementBody(
  el: FacadeElement, ex: number, ey: number, ew: number, eh: number,
  pxPerInch: number, elColor: string, activeFinish: RenderFinish2D,
  hideArrows = false, sunSettings?: ArchSunSettings, sunFromLeft = true,
  vanishX?: number, horizonY?: number, focalPx?: number,
  effectiveRecessDepth?: number, suppressWoodSoffit?: boolean, suppressLeds?: boolean,
  idPrefix?: string, premiumOn = false
) {
  // Premium (v17.77 ALL elements): Window keeps its bespoke rebuild;
  // every other kind keeps its own true-depth drawing and gains the
  // shared category-aware premium layer (architrave/cap/sill/shadow/
  // hardware, edge-only so holes stay see-through).
  // v17.91 array repeat: real copies (same spacing as 3D), not dashed
  // placeholders. Premium/parity overlays ride each copy.
  if ((el.dynamicArray ?? 1) > 1) {
    const copies = arrayCopies(el);
    return (<g data-array-copies={copies.length}>{copies.map((copy, i) => (
      <g key={copy.id} transform={`translate(${(copy.xInches - el.xInches) * pxPerInch} 0)`}>
        {renderUpgradedElementBody({ ...copy, color: elColor }, ex, ey, ew, eh, pxPerInch, elColor, activeFinish, hideArrows, sunSettings, sunFromLeft, vanishX, horizonY, focalPx, effectiveRecessDepth, suppressWoodSoffit, suppressLeds, idPrefix, premiumOn)}
        {i > 0 && <DynamicOverlay el={copy} x={ex} y={ey} width={ew} height={eh} />}
      </g>))}</g>);
  }
  if (premiumOn && el.kind === 'window') {
    return <PremiumWindowSvg el={el} x={ex} y={ey} width={ew} height={eh} pxPerInch={pxPerInch} color={elColor} />;
  }
  const body = renderUpgradedElementBodyBase(el, ex, ey, ew, eh, pxPerInch, elColor, activeFinish, hideArrows, sunSettings, sunFromLeft, vanishX, horizonY, focalPx, effectiveRecessDepth, suppressWoodSoffit, suppressLeds, idPrefix);
  const parity = <ParityOverlay2D el={{ ...el, color: elColor }} x={ex} y={ey} width={ew} height={eh} pxPerInch={pxPerInch} />;
  if (!premiumOn) return (<>{body}{parity}</>);
  return (<>{body}{parity}<PremiumElementOverlay el={el} x={ex} y={ey} width={ew} height={eh} pxPerInch={pxPerInch} color={elColor} /></>);
}
function renderUpgradedElementBodyBase(
  el: FacadeElement, ex: number, ey: number, ew: number, eh: number,
  pxPerInch: number, elColor: string, activeFinish: RenderFinish2D,
  hideArrows = false, sunSettings?: ArchSunSettings, sunFromLeft = true,
  vanishX?: number, horizonY?: number, focalPx?: number,
  effectiveRecessDepth?: number, suppressWoodSoffit?: boolean, suppressLeds?: boolean,
  idPrefix?: string
) {
  const recDepth = effectiveRecessDepth ?? el.recessDepthInches;
  const ins = recessInset(el.kind, ew, eh, pxPerInch, recDepth, { x: ex, y: ey, vanishX, horizonY, focalPx });
  if (!ins) {
    return renderUpgradedElementBodyInner(el, ex, ey, ew, eh, pxPerInch, elColor, activeFinish, hideArrows, sunSettings, idPrefix);
  }
  return (
    <RecessBoxFrame kind={el.kind} x={ex} y={ey} width={ew} height={eh}
      pxPerInch={pxPerInch} recessDepthInches={recDepth}
      mode={activeFinish} lightingMode={sunSettings?.lightingMode ?? 'day'}
      sunFromLeft={sunFromLeft} vanishX={vanishX} horizonY={horizonY} focalPx={focalPx}
      suppressWoodSoffit={suppressWoodSoffit} suppressLeds={suppressLeds}>
      {renderUpgradedElementBodyInner(
        el, ex + ins.ixLeft, ey + ins.iyTop, ew - ins.ixLeft - ins.ixRight,
        eh - ins.iyTop - ins.iyBot, pxPerInch, elColor, activeFinish,
        hideArrows, sunSettings, idPrefix
      )}
    </RecessBoxFrame>
  );
}

function renderUpgradedElementBodyInner(
  el: FacadeElement,
  ex: number,
  ey: number,
  ew: number,
  eh: number,
  pxPerInch: number,
  elColor: string,
  activeFinish: RenderFinish2D,
  hideArrows = false,
  sunSettings?: ArchSunSettings,
  idPrefix?: string
) {
  if (el.kind === 'planter-box' || el.kind === 'planter-bed' || el.kind === 'roof-terrace-planter' || el.kind === 'roof-garden-bed') {
    return (
      <ArchConcretePlanter
        x={ex}
        y={ey}
        width={ew}
        height={eh}
        pxPerInch={pxPerInch}
        boxColor={elColor}
        mode={activeFinish}
      />
    );
  }

  if (el.kind === 'tropical-plant') {
    return (
      <ArchPottedPlant
        x={ex}
        y={ey}
        width={ew}
        height={eh}
        mode={activeFinish}
      />
    );
  }

  if (el.kind === 'hanging-planter') {
    return <ArchHangingPlanter x={ex} y={ey} width={ew} height={eh} mode={activeFinish} />;
  }
  if (el.kind === 'wall-mounted-planter') {
    return (
      <ArchWallMountedPlanter x={ex} y={ey} width={ew} height={eh}
        pxPerInch={pxPerInch} boxColor={elColor} mode={activeFinish} />
    );
  }
  if (el.kind === 'landscape-tree' || el.kind === 'neem-tree') {
    // Stage 10: landscape tree = parametric neem in 3D, neem sprite in 2D.
    return <ArchNeemTree x={ex} y={ey} width={ew} height={eh} mode={activeFinish} />;
  }
  if (el.kind === 'palm-tree') {
    return <ArchPalmTree x={ex} y={ey} width={ew} height={eh} mode={activeFinish} />;
  }
  if (el.kind === 'bougainvillea') {
    return <ArchBougainvillea x={ex} y={ey} width={ew} height={eh} mode={activeFinish} />;
  }
  if (el.kind === 'shrub-plant') {
    return <ArchShrubPlant x={ex} y={ey} width={ew} height={eh} mode={activeFinish} />;
  }
  if (el.kind === 'stone-gate-pillar-planter') {
    return (
      <ArchStonePillarPlanter x={ex} y={ey} width={ew} height={eh}
        pxPerInch={pxPerInch} boxColor={elColor} mode={activeFinish} />
    );
  }
  if (el.kind === 'entrance-steps' || el.kind === 'plinth-steps') {
    return (
      <ArchForegroundEntranceSteps x={ex} y={ey} width={ew} height={eh}
        stepColor={elColor} mode={activeFinish} />
    );
  }

  if (el.kind === 'terrace-glass-planter-railing') {
    const tokens = getFinishTokens(activeFinish);
    const railH = Math.max(2.2, Math.min(eh * 0.1, 2.8 * pxPerInch));
    const shoeH = Math.max(2.4, Math.min(eh * 0.14, 3.2 * pxPerInch));
    const postW = Math.max(1.8, Math.min(ew * 0.024, 2.2 * pxPerInch));
    const panels = Math.max(2, Math.min(5, Math.round(ew / Math.max(26, 34 * pxPerInch))));
    const panelW = ew / panels;
    const glassY = ey + railH;
    const glassH = Math.max(4, eh - railH - shoeH);
    const metalFill = tokens.monochromeClay ? '#5C616A' : (elColor || '#383C42');

    return (
      <g data-element-shape="terrace-glass-planter-railing">
        {/* Desaturated botanical foliage visible cleanly behind tempered glass */}
        <ArchBalconyPlanterFoliage
          x={ex + 2}
          baseY={ey + eh - shoeH}
          width={Math.max(8, ew - 4)}
          maxHeight={Math.max(8, glassH * 0.88)}
          mode={activeFinish}
        />
        {/* Tempered glass balustrade panels + subtle reflection + steel clamps */}
        {Array.from({ length: panels }).map((_, idx) => {
          const gx = ex + idx * panelW + postW * 0.55;
          const gw = Math.max(2, panelW - postW * 1.1);
          const clampSz = Math.max(1.4, Math.min(2.4, 1.8 * pxPerInch));
          return (
            <g key={`tgpr-p-${idx}`}>
              <rect
                x={gx}
                y={glassY}
                width={gw}
                height={glassH}
                fill={tokens.monochromeClay ? '#CFD4DC' : '#B9C7CC'}
                fillOpacity={0.34}
                stroke={tokens.inkDetail}
                strokeWidth={tokens.swHairline}
              />
              <polygon
                points={`${gx + gw * 0.1},${glassY} ${gx + gw * 0.36},${glassY} ${gx + gw * 0.16},${glassY + glassH} ${gx},${glassY + glassH}`}
                fill="#FFFFFF"
                fillOpacity={0.32}
              />
              {[0.24, 0.76].map((frac, ci) => (
                <g key={`tgpr-cl-${idx}-${ci}`}>
                  <rect
                    x={gx - 0.5}
                    y={glassY + glassH * frac - clampSz / 2}
                    width={clampSz}
                    height={clampSz}
                    fill="#D7DADF"
                    stroke={tokens.inkProfile}
                    strokeWidth={0.5}
                  />
                  <rect
                    x={gx + gw - clampSz + 0.5}
                    y={glassY + glassH * frac - clampSz / 2}
                    width={clampSz}
                    height={clampSz}
                    fill="#D7DADF"
                    stroke={tokens.inkProfile}
                    strokeWidth={0.5}
                  />
                </g>
              ))}
            </g>
          );
        })}
        {/* Slender stanchion posts */}
        {Array.from({ length: panels + 1 }).map((_, idx) => {
          const px =
            idx === 0
              ? ex
              : idx === panels
                ? ex + ew - postW
                : ex + idx * panelW - postW / 2;
          return (
            <rect
              key={`tgpr-post-${idx}`}
              x={px}
              y={ey + railH * 0.5}
              width={postW}
              height={Math.max(4, eh - railH * 0.5 - shoeH * 0.4)}
              fill={metalFill}
              stroke={tokens.inkProfile}
              strokeWidth={tokens.swHairline}
            />
          );
        })}
        {/* Top handrail & bottom kerb shoe */}
        <rect
          x={ex - 0.8}
          y={ey}
          width={ew + 1.6}
          height={railH}
          fill={metalFill}
          stroke={tokens.inkProfile}
          strokeWidth={tokens.swDetail}
        />
        <line
          x1={ex}
          y1={ey + railH * 0.3}
          x2={ex + ew}
          y2={ey + railH * 0.3}
          stroke="#FFFFFF"
          strokeOpacity={0.35}
          strokeWidth={0.6}
        />
        <rect
          x={ex}
          y={ey + eh - shoeH}
          width={ew}
          height={shoeH}
          fill={tokens.monochromeClay ? '#E2E5EA' : '#50545A'}
          stroke={tokens.inkProfile}
          strokeWidth={tokens.swDetail}
        />
      </g>
    );
  }

  // Phase 2 hero elements (~57 kinds); null = fall back to ElementDrawing.
  const hero = renderHeroElement(el, ex, ey, ew, eh, pxPerInch, elColor, activeFinish, sunSettings, idPrefix);
  if (hero) return hero;

  return (
    <ElementDrawing
      kind={el.kind}
      style={el.style}
      borderStyle={el.borderStyle}
      railingStyle={el.railingStyle}
      frameStyle={el.frameStyle}
      divisions={el.divisions}
      curtainStyle={el.curtainStyle}
      revealDepthInches={el.revealDepthInches}
      recessDepthInches={0}
      x={ex}
      y={ey}
      width={ew}
      height={eh}
      pxPerInch={pxPerInch}
      color={elColor}
      secondaryColor={el.secondaryColor}
      accentColor={el.accentColor}
                          dynamicParams={el.dynamicParams}
      hideArrows={hideArrows}
    />
  );
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4.0;
const ZOOM_STEP = 0.25;
const RULER_TOP_H = 24;
const RULER_LEFT_W = 28;
const DEFAULT_DATUM_SETTINGS = getDefaultDatumSettings();

function formatSignedFeetInches(totalInches: number): string {
  const rounded = Math.round(totalInches);
  if (rounded < 0) {
    return `-${formatInches(Math.abs(rounded))}`;
  }
  return formatInches(rounded);
}

function pickRulerSteps(screenPxPerFoot: number): {
  majorFeet: number;
  minorInches: number;
} {
  let majorFeet: number;
  if (screenPxPerFoot >= 34) {
    majorFeet = 1;
  } else if (screenPxPerFoot >= 18) {
    majorFeet = 2;
  } else if (screenPxPerFoot >= 8) {
    majorFeet = 5;
  } else if (screenPxPerFoot >= 4) {
    majorFeet = 10;
  } else {
    majorFeet = 20;
  }

  let minorInches: number;
  if (screenPxPerFoot >= 96) {
    minorInches = 1;
  } else if (screenPxPerFoot >= 44) {
    minorInches = 3;
  } else if (screenPxPerFoot >= 18) {
    minorInches = 6;
  } else if (screenPxPerFoot >= 7) {
    minorInches = 12;
  } else {
    minorInches = 60;
  }

  return { majorFeet, minorInches };
}


function ArchitecturalDraftingOverlay({ model, toX, toY, plotLeftPx, plotRightPx, topY, groundY, ink = '#1E242B', gridLinesInches, datumXPx }: {
  model: ElevationModel; toX: (n: number) => number; toY: (n: number) => number;
  plotLeftPx: number; plotRightPx: number; topY?: number; groundY: number; ink?: string;
  gridLinesInches?: number[];
  /** Datum column x — placed clear of the right height-dimension chain. */
  datumXPx?: number;
}) {
  const levels = [
    { label: 'G.L.', inches: 0 },
    ...model.floors.map((f) => ({ label: f.code, inches: f.floorLevelInches })),
    { label: 'ROOF', inches: model.terraceLevelInches },
    ...(model.parapetHeightInches > 0 ? [{ label: 'T.O.P.', inches: model.parapetTopInches }] : []),
  ];
  const datumX = datumXPx ?? plotRightPx + 18;
  const lines = gridLinesInches && gridLinesInches.length >= 2
    ? gridLinesInches
    : [0, Math.round(model.plotWidthInches / 2), model.plotWidthInches];
  // Bay chain sits above the highest element (topY = display top, incl.
  // pergola/mumty), with the OVERALL line above it — clear of the mode pill
  // via the reserved top margin in ElevationCanvas.
  const dimY = (topY ?? toY(model.totalHeightInches)) - 32;
  const halo = {
    paintOrder: 'stroke' as const,
    stroke: '#FFFFFF',
    strokeWidth: 3.5,
    strokeLinejoin: 'round' as const,
  };

  return (
    <g pointerEvents="none" aria-hidden="true" data-arch-drafting-overlay="true">
      {levels.map((lv) => { const ly = toY(lv.inches); return (
        <g key={`dt-${lv.label}-${lv.inches}`}>
          <line x1={plotRightPx + 2} y1={ly} x2={datumX + 52} y2={ly} stroke={ink} strokeOpacity={0.38} strokeWidth={0.65} strokeDasharray="3 2" />
          <polygon points={`${datumX},${ly} ${datumX - 4.5},${ly - 7} ${datumX + 4.5},${ly - 7}`} fill={ink} />
          <text x={datumX + 7} y={ly - 2.5} fontSize={8.5} fontWeight={700} fill={ink} fontFamily="ui-monospace, monospace" {...halo}>{formatDatumLevel(lv.inches)}</text>
          <text x={datumX + 7} y={ly + 8.5} fontSize={7.5} fill="#475569" {...halo}>({lv.label})</text>
        </g> ); })}
      <line x1={plotLeftPx - 28} y1={groundY} x2={plotRightPx + 28} y2={groundY} stroke={ink} strokeWidth={2.4} />

      {/* Bay-by-bay dimensions */}
      <g>
        <line x1={plotLeftPx} y1={dimY - 24} x2={plotLeftPx} y2={(topY ?? dimY + 32) - 6} stroke={ink} strokeOpacity={0.3} strokeWidth={0.6} strokeDasharray="3 2" />
        <line x1={plotRightPx} y1={dimY - 24} x2={plotRightPx} y2={(topY ?? dimY + 32) - 6} stroke={ink} strokeOpacity={0.3} strokeWidth={0.6} strokeDasharray="3 2" />
        <line x1={plotLeftPx} y1={dimY} x2={plotRightPx} y2={dimY} stroke={ink} strokeWidth={0.65} />
        {lines.map((gxIn, i) => {
          const gx = toX(gxIn);
          return (
            <g key={`dim-tick-${i}`}>
              <line x1={gx} y1={dimY - 4} x2={gx} y2={dimY + 4} stroke={ink} strokeWidth={0.65} />
              <ArchTick x={gx} y={dimY} size={3} stroke={ink} strokeWidth={1} />
              {i < lines.length - 1 && (
                <text x={(gx + toX(lines[i+1])) / 2} y={dimY - 4} textAnchor="middle" fontSize={8} fill={ink} fontFamily="ui-monospace, monospace" {...halo}>
                  {formatFeetToFeetInches((lines[i+1] - gxIn) / 12)}
                </text>
              )}
            </g>
          );
        })}
        {/* Total width above */}
        <line x1={plotLeftPx} y1={dimY - 18} x2={plotRightPx} y2={dimY - 18} stroke={ink} strokeWidth={0.65} />
        <ArchTick x={plotLeftPx} y={dimY - 18} size={3} stroke={ink} strokeWidth={1} />
        <ArchTick x={plotRightPx} y={dimY - 18} size={3} stroke={ink} strokeWidth={1} />
        <text x={(plotLeftPx + plotRightPx) / 2} y={dimY - 23} textAnchor="middle" fontSize={8.5} fontWeight={600} fill={ink} fontFamily="ui-monospace, monospace" {...halo}>
          OVERALL: {formatFeetToFeetInches(model.plotWidthInches / 12)}
        </text>
      </g>
    </g>
  );
}


function InteractiveAnnotationsLayer({
  model, xAt, yAt, groundY, pxPerInch, effectiveZoom, topY, snapEnabled, fixedSize,
  showGridBubbles, callouts, gridLinesInches, onBeginHistoryBatch,
  onUpdateCallout, onDeleteCallout, onUpdateGridLines,
}: {
  model: ElevationModel;
  xAt: (inches: number) => number;
  yAt: (inches: number) => number;
  groundY: number;
  pxPerInch: number;
  effectiveZoom: number;
  topY: number;
  snapEnabled: boolean;
  fixedSize: boolean;
  showGridBubbles: boolean;
  callouts: CustomCallout[];
  gridLinesInches?: number[];
  onBeginHistoryBatch?: () => void;
  onUpdateCallout?: (id: string, patch: Partial<CustomCallout>, opts?: { skipHistory?: boolean }) => void;
  onDeleteCallout?: (id: string) => void;
  onUpdateGridLines?: (lines: number[], opts?: { skipHistory?: boolean }) => void;
}) {
  const dragRef = useRef<
    | { kind: 'dot' | 'label'; id: string; startX: number; startY: number; ox: number; oy: number; recorded: boolean }
    | { kind: 'grid'; idx: number; startX: number; startY: number; ox: number; lines: number[]; recorded: boolean }
    | null
  >(null);
  const lines = gridLinesInches && gridLinesInches.length >= 2
    ? gridLinesInches
    : [0, Math.round(model.plotWidthInches / 2), model.plotWidthInches];
  const scale = pxPerInch * effectiveZoom;
  const bubbleY = topY - 22;
  const ink = '#1E242B';

  const onMove = (e: ReactPointerEvent<SVGGElement>) => {
    const d = dragRef.current;
    if (!d || scale <= 0) return;
    e.stopPropagation();
    const dxIn = (e.clientX - d.startX) / scale;
    const dyIn = -(e.clientY - d.startY) / scale;
    if (!d.recorded && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) >= 3) {
      d.recorded = true;
      onBeginHistoryBatch?.();
    }
    if (!d.recorded) return;
    if (d.kind === 'dot' && onUpdateCallout) {
      onUpdateCallout(d.id, {
        targetXInches: Math.round(snapInches(d.ox + dxIn, snapEnabled)),
        targetYInches: Math.round(snapInches(d.oy + dyIn, snapEnabled)),
      }, { skipHistory: true });
    } else if (d.kind === 'label' && onUpdateCallout) {
      onUpdateCallout(d.id, {
        labelXInches: Math.round(d.ox + dxIn),
        labelYInches: Math.round(d.oy + dyIn),
      }, { skipHistory: true });
    } else if (d.kind === 'grid' && onUpdateGridLines) {
      const nextVal = Math.max(0, Math.min(model.plotWidthInches, Math.round(snapInches(d.ox + dxIn, snapEnabled))));
      const nextLines = [...d.lines];
      nextLines[d.idx] = nextVal;
      onUpdateGridLines(nextLines, { skipHistory: true });
    }
  };
  const onUp = (e: ReactPointerEvent<SVGGElement>) => {
    if (!dragRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    dragRef.current = null;
  };

  return (
    <g data-interactive-annotations="true" onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      {showGridBubbles && (
        <g>
          {lines.map((gxIn, idx) => {
            const gx = xAt(gxIn);
            return (
              <g key={`igrid-${idx}`}
                style={fixedSize ? undefined : { cursor: 'ew-resize', touchAction: 'none' }}
                onPointerDown={(e) => {
                  if (fixedSize || !onUpdateGridLines) return;
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragRef.current = { kind: 'grid', idx, startX: e.clientX, startY: e.clientY, ox: gxIn, lines: [...lines], recorded: false };
                }}
                onDoubleClick={(e) => {
                  if (fixedSize || !onUpdateGridLines || lines.length <= 2) return;
                  e.stopPropagation();
                  onUpdateGridLines(lines.filter((_, i) => i !== idx));
                }}>
                <line x1={gx} y1={bubbleY + 9} x2={gx} y2={groundY} stroke={ink} strokeOpacity={0.28} strokeWidth={0.7} strokeDasharray="4 3" pointerEvents="none" />
                <circle cx={gx} cy={bubbleY} r={8.5} fill="#FFFFFF" stroke={ink} strokeWidth={1.15} />
                <text x={gx} y={bubbleY + 3.2} textAnchor="middle" fontSize={9} fontWeight={700} fill={ink} pointerEvents="none">{idx + 1}</text>
              </g>
            );
          })}
          {!fixedSize && onUpdateGridLines && lines.length < 8 && (
            <g data-export-exclude="true" style={{ cursor: 'pointer' }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                const sorted = [...lines].sort((a, b) => a - b);
                let bestMid = Math.round(model.plotWidthInches / 2);
                let bestGap = -1;
                for (let i = 0; i < sorted.length - 1; i++) {
                  const gap = sorted[i + 1] - sorted[i];
                  if (gap > bestGap) { bestGap = gap; bestMid = Math.round((sorted[i] + sorted[i + 1]) / 2); }
                }
                onUpdateGridLines([...sorted, bestMid].sort((a, b) => a - b));
              }}>
              <circle cx={xAt(model.plotWidthInches) + 20} cy={bubbleY} r={7} fill="#EFF6FF" stroke="#1D4ED8" strokeWidth={1} />
              <text x={xAt(model.plotWidthInches) + 20} y={bubbleY + 3.2} textAnchor="middle" fontSize={10} fontWeight={700} fill="#1D4ED8">+</text>
            </g>
          )}
        </g>
      )}
      {callouts.map((c) => {
        const tx = xAt(c.targetXInches);
        const ty = yAt(c.targetYInches);
        const lx = xAt(c.labelXInches);
        const ly = yAt(c.labelYInches);
        const isRight = lx >= tx;
        const elbowX = isRight ? lx - 10 : lx + 10;
        const pillW = Math.max(58, c.text.length * 5.6 + 14);
        const pillX = isRight ? lx - 2 : lx - pillW + 2;
        return (
          <g key={c.id} data-custom-callout={c.id}>
            <polyline points={`${tx},${ty} ${elbowX},${ly} ${lx},${ly}`} fill="none" stroke={ink} strokeWidth={0.95} pointerEvents="none" />
            <g style={fixedSize ? undefined : { cursor: 'move', touchAction: 'none' }}
              onPointerDown={(e) => {
                if (fixedSize || !onUpdateCallout) return;
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                dragRef.current = { kind: 'dot', id: c.id, startX: e.clientX, startY: e.clientY, ox: c.targetXInches, oy: c.targetYInches, recorded: false };
              }}>
              <circle cx={tx} cy={ty} r={8} fill="transparent" data-export-exclude="true" />
              <circle cx={tx} cy={ty} r={2.8} fill={ink} stroke="#FFFFFF" strokeWidth={0.9} />
            </g>
            <g style={fixedSize ? undefined : { cursor: 'move', touchAction: 'none' }}
              onPointerDown={(e) => {
                if (fixedSize || !onUpdateCallout) return;
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                dragRef.current = { kind: 'label', id: c.id, startX: e.clientX, startY: e.clientY, ox: c.labelXInches, oy: c.labelYInches, recorded: false };
              }}
              onDoubleClick={(e) => {
                if (fixedSize || !onUpdateCallout) return;
                e.stopPropagation();
                const edited = window.prompt('Edit callout note:', c.text);
                if (edited !== null && edited.trim()) onUpdateCallout(c.id, { text: edited.trim() });
              }}>
              <rect x={pillX} y={ly - 9} width={pillW} height={17} rx={2.5} fill="#FFFFFF" fillOpacity={0.92} stroke="#CBD5E1" strokeWidth={0.7} />
              <text x={isRight ? lx + 4 : lx - 4} y={ly + 3} textAnchor={isRight ? 'start' : 'end'} fontSize={9} fontWeight={600} fill={ink} fontFamily="'Plus Jakarta Sans', sans-serif">{c.text.toUpperCase()}</text>
              {!fixedSize && onDeleteCallout && (
                <g data-export-exclude="true" style={{ cursor: 'pointer' }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => { e.stopPropagation(); onDeleteCallout(c.id); }}>
                  <circle cx={isRight ? pillX + pillW + 5 : pillX - 5} cy={ly - 0.5} r={5.5} fill="#FEE2E2" stroke="#DC2626" strokeWidth={0.7} />
                  <text x={isRight ? pillX + pillW + 5 : pillX - 5} y={ly + 2.4} textAnchor="middle" fontSize={8} fontWeight={700} fill="#DC2626">×</text>
                </g>
              )}
            </g>
          </g>
        );
      })}
    </g>
  );
}

export const ElevationCanvas = forwardRef<
  ElevationCanvasHandle,
  ElevationCanvasProps
>(function ElevationCanvas(
  {
    side = 'front',
    model,
    parapetStyle = DEFAULT_PARAPET_STYLE,
    parapetColors,
    elements,
    floorColors,
    floorFinishes,
    floorMaterials,
    selectedId,
    selectedIds,
    snapEnabled,
    datumSettings = DEFAULT_DATUM_SETTINGS,
    compoundZoneEnabled = false,
    dropPreview,
    isDraggingRoofElement = false,
    isDraggingCompoundElement = false,
    fixedSize,
    fixedPxPerInch,
    renderFinish2D,
    showSceneOverride,
    sunSettings,
    showPresentationCallouts,
    projectTitle = 'Contemporary Facade',
    authorName = 'A. Architect',
    hiddenLayers,
    lockedLayers,
    measureMode = false,
    measurePoints = [],
    onMeasurePoint,
    calloutMode = false,
    customCallouts = [],
    gridLinesInches,
    onAddCallout,
    onUpdateCallout,
    onDeleteCallout,
    onUpdateGridLines,
    onSelectElement,
    onMarqueeSelect,
    onSelectFloor,
    onBeginHistoryBatch,
    onUpdateElement,
  },
  ref
) {
  // Per-instance SVG def-ID prefix: main canvas, 4-Side sheet canvases and
  // thumbnails can share one document without duplicate pattern/gradient
  // ids, and every url(#…) resolves inside its own canvas.
  const svgIdPrefix = useId().replace(/[^a-zA-Z0-9]/g, '');
  const uid = (id: string) => `${svgIdPrefix}-${id}`;
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [measuredSize, setMeasuredSize] = useState<ViewportSize>({
    width: 860,
    height: 620,
  });
  const size = fixedSize ?? measuredSize;
  const sideLabel =
    side === 'left'
      ? 'Left Side Elevation'
      : side === 'right'
        ? 'Right Side Elevation'
        : side === 'rear'
          ? 'Rear Elevation'
          : 'Front Elevation';

  // Centralized 2D architectural studio finish state (persisted across sessions)
  const [localFinish, setLocalFinish] = useState<RenderFinish2D>(() =>
    readStoredFinish2D()
  );
  // Reel export (v17.74) temporarily switches finish to capture a true
  // clay render, then switches back. Not persisted to storage.
  useEffect(() => {
    const onFinish = (e: Event) => {
      const d = (e as CustomEvent<RenderFinish2D>).detail;
      if (d && isRenderFinish2D(d)) setLocalFinish(d);
    };
    window.addEventListener(FINISH_2D_SYNC_EVENT, onFinish);
    return () => window.removeEventListener(FINISH_2D_SYNC_EVENT, onFinish);
  }, []);
  const [localCallouts, setLocalCallouts] = useState<boolean>(false);
  const [localSun, setLocalSun] = useState<ArchSunSettings>(() => readStoredSunSettings());
  const [sunPopoverOpen, setSunPopoverOpen] = useState(false);
  const [showScene, setShowScene] = useState<boolean>(() => {
    try { return window.localStorage.getItem('facade-studio-show-scene-v1') !== '0'; }
    catch { return true; }
  });
  // 2D Background (v17.71): PopFacade-style options; default = current
  // background unchanged. Stored + synced so exports/4-side match.
  const [background2D, setBackground2D] = useState<Background2D>(() => readStoredBackground2D());
  useEffect(() => {
    const onBg = (e: Event) => {
      const d = (e as CustomEvent<Background2D>).detail;
      if (d) setBackground2D(d);
    };
    window.addEventListener(BACKGROUND_2D_SYNC_EVENT, onBg);
    return () => window.removeEventListener(BACKGROUND_2D_SYNC_EVENT, onBg);
  }, []);
  const handleSelectBackground = useCallback((next: Background2D) => {
    setBackground2D(next);
    saveStoredBackground2D(next);
  }, []);

  // Depth switch (v17.72): OFF = flat pure 2D (no shadows/recess/
  // gradients/bevels), ON = current 3D-in-2D look. Default ON.
  const [depthOn, setDepthOn] = useState<boolean>(() => readStoredDepth2D());
  useEffect(() => {
    const onDepth = (e: Event) => {
      const d = (e as CustomEvent<boolean>).detail;
      if (typeof d === 'boolean') setDepthOn(d);
    };
    window.addEventListener(DEPTH_2D_SYNC_EVENT, onDepth);
    return () => window.removeEventListener(DEPTH_2D_SYNC_EVENT, onDepth);
  }, []);
  const toggleDepth = useCallback(() => {
    setDepthOn((v) => { saveStoredDepth2D(!v); return !v; });
  }, []);
  // Premium switch (v17.76): OFF = old look, ON = premium rebuild
  // (Window first). Persisted; exports follow the rendered SVG/3D.
  const [premiumOn, setPremiumOn] = usePremiumLook();
  const togglePremium = useCallback(() => {
    setPremiumOn(!premiumOn);
  }, [premiumOn, setPremiumOn]);

  const toggleShowScene = useCallback(() => {
    setShowScene((v) => {
      try { window.localStorage.setItem('facade-studio-show-scene-v1', v ? '0' : '1'); } catch { /* ignore */ }
      return !v;
    });
  }, []);

  useEffect(() => {
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<ArchSunSettings>).detail;
      if (detail) setLocalSun(detail);
    };
    window.addEventListener(ARCH_SUN_SYNC_EVENT, onSync);
    return () => window.removeEventListener(ARCH_SUN_SYNC_EVENT, onSync);
  }, []);

  const effectiveShowScene: boolean = showSceneOverride ?? showScene;
  const activeFinish: RenderFinish2D = renderFinish2D ?? localFinish;
  const activeSun: ArchSunSettings = sunSettings ?? localSun;
  const realSun = activeSun.realSunEnabled ? realSunShadow(activeSun) : null;
  // Shadow falls left when dxFactor < 0 (e.g. 10 AM sun on a south facade).
  const shadowSide = realSun && realSun.dxFactor < -0.05 ? 'left' : 'right';
  const sunFromLeft = shadowSide !== 'left';
  const showCallouts: boolean = showPresentationCallouts ?? localCallouts;
  const finishTokens = getFinishTokens(activeFinish);
  const lightTokens = getLightingTokens(activeSun.lightingMode);
  const isPresentationSheet = showCallouts || Boolean(fixedSize) || finishTokens.monochromeClay || activeFinish === 'photoreal-daylight';
  const hasSlabLeds = elements.some((el) => el.kind === 'cantilever-slab-leds');
  const isGroundForegroundEl = useCallback(
    (el: FacadeElement) =>
      isForegroundLandscapeKind(el.kind) &&
      !isCompoundElementKind(el.kind) &&
      el.yInches <= model.plinthTopInches + 30,
    [model.plinthTopInches]
  );
  const isClayMode = finishTokens.monochromeClay;
  // Clean presentation finishes (Hand-Rendered / SketchUp Clay) vs technical Arch Ink.
  const isCleanFinish = activeFinish !== 'architectural-ink';

  const handleSelectFinish = useCallback((next: RenderFinish2D) => {
    setLocalFinish(next);
    try {
      window.localStorage.setItem(FINISH_STORAGE_KEY, next);
    } catch {
      // ignore storage failure
    }
  }, []);

  const updateSun = useCallback((patch: Partial<ArchSunSettings>) => {
    setLocalSun((prev) => {
      const next: ArchSunSettings = {
        ...prev,
        ...patch,
        sunAngleDeg: clampSunAngle(patch.sunAngleDeg ?? prev.sunAngleDeg),
        shadowIntensity: clampShadowIntensity(patch.shadowIntensity ?? prev.shadowIntensity),
        lightingMode: patch.lightingMode ?? prev.lightingMode,
        latitudeDeg: clampLatitude(patch.latitudeDeg ?? prev.latitudeDeg),
        longitudeDeg: clampLongitude(patch.longitudeDeg ?? prev.longitudeDeg),
        dateISO: isValidISODate(patch.dateISO) ? patch.dateISO : prev.dateISO,
        timeMinutes: clampTimeMinutes(patch.timeMinutes ?? prev.timeMinutes),
        facingDeg: clampFacingDeg(patch.facingDeg ?? prev.facingDeg),
      };
      saveStoredSunSettings(next);
      return next;
    });
  }, []);

  const [zoom, setZoom] = useState<number>(1);
  const effectiveZoom = fixedSize ? 1 : zoom;
  const [scrollPos, setScrollPos] = useState<{ left: number; top: number }>({
    left: 0,
    top: 0,
  });
  const topCursorRef = useRef<SVGGElement>(null);
  const leftCursorRef = useRef<SVGGElement>(null);
  const coordXRef = useRef<HTMLSpanElement>(null);
  const coordYRef = useRef<HTMLSpanElement>(null);

  const pendingScrollRef = useRef<{
    fx: number;
    fy: number;
    ox?: number;
    oy?: number;
  } | null>(null);
  const zoomRef = useRef(1);
  zoomRef.current = zoom;

  const gestureRef = useRef<{
    pointers: Map<number, { x: number; y: number }>;
    pinch: { startDist: number; startZoom: number } | null;
    pan: {
      id: number;
      lastX: number;
      lastY: number;
      startX: number;
      startY: number;
      startTime: number;
      moved: boolean;
    } | null;
    lastTap: { time: number; x: number; y: number } | null;
    starts: Map<number, { x: number; y: number; time: number }>;
  }>({
    pointers: new Map(),
    pinch: null,
    pan: null,
    lastTap: null,
    starts: new Map(),
  });
  const wheelAccumRef = useRef<{ sum: number; lastTime: number }>({
    sum: 0,
    lastTime: 0,
  });
  const applyZoomStepRef = useRef<(direction: 1 | -1) => void>(() => {});

  const interactionRef = useRef<ActiveInteraction | null>(null);
  const [marquee, setMarquee] = useState<{x1:number;y1:number;x2:number;y2:number;additive:boolean}|null>(null);
  const marqueeRef = useRef<typeof marquee>(null);
  const toSvgLocal = (clientX:number, clientY:number) => {
    const svgEl = svgRef.current; if(!svgEl) return null;
    const r = svgEl.getBoundingClientRect();
    return { x:(clientX-r.left)*(size.width/Math.max(1,r.width)), y:(clientY-r.top)*(size.height/Math.max(1,r.height)) };
  };
  const [liveBadge, setLiveBadge] = useState<{
    x: number;
    y: number;
    text: string;
  } | null>(null);

  /** Rayon-style snap alignment guides shown while dragging (inches) */
  const [activeGuides, setActiveGuides] = useState<{
    vertical: number | null;
    horizontal: number | null;
  }>({ vertical: null, horizontal: null });

  const selectedIdSet = useMemo(
    () => new Set(selectedIds ?? (selectedId ? [selectedId] : [])),
    [selectedIds, selectedId]
  );

  const visibleElements = useMemo(
    () =>
      elements.filter(
        (el) => !isLayerHidden(hiddenLayers, getElementLayer(el.kind))
      ),
    [elements, hiddenLayers]
  );

  const hideWall = isLayerHidden(hiddenLayers, 'wall');
  const hideText = isLayerHidden(hiddenLayers, 'text');

  /** Combined mirror (horizontal) + flip-vertical transform around an element's centre */
  const elementFlipTransform = (
    el: FacadeElement,
    ex: number,
    ey: number,
    ew: number,
    eh: number
  ): string | undefined => {
    const sx = el.mirrored ? -1 : 1;
    const sy = el.flippedVertical ? -1 : 1;
    if (sx === 1 && sy === 1) return undefined;
    const cx = ex + ew / 2;
    const cy = ey + eh / 2;
    return `translate(${cx} ${cy}) scale(${sx} ${sy}) translate(${-cx} ${-cy})`;
  };

  const [editingLabelId, setEditingLabelId] = useState<string | null>(null);
  const [editingLabelValue, setEditingLabelValue] = useState<string>('');
  const labelInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (fixedSize) return;
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setMeasuredSize({
          width: Math.round(Math.min(rect.width, window.innerWidth)),
          height: Math.round(Math.min(rect.height, window.innerHeight)),
        });
      }
    };

    updateSize();
    const observer = new ResizeObserver(() => updateSize());
    observer.observe(el);

    return () => observer.disconnect();
  }, [fixedSize]);

  useEffect(() => {
    if (editingLabelId && labelInputRef.current) {
      labelInputRef.current.focus();
      labelInputRef.current.select();
    }
  }, [editingLabelId]);

  useEffect(() => {
    if (editingLabelId && !elements.some((e) => e.id === editingLabelId)) {
      setEditingLabelId(null);
    }
  }, [editingLabelId, elements]);

  const isCompact = size.width < 520;
  const isVeryCompact = size.width < 380;

  const showCompoundZoneStrip = !fixedSize && compoundZoneEnabled;
  const compoundStripH = isCompact ? 18 : 22;

  // Dimension/datum annotation belongs to Arch Ink (and to interactive Hand-Rendered
  // editing, where exact readouts matter). Clean presentation renders — SketchUp Clay
  // always, Hand-Rendered on fixed-size sheets/exports, and callout mode — stay free of
  // dimension chains, datum labels and the blue total/plot-width lines; the scale bar
  // and footer caption still carry size. Margins follow suit so the building reclaims
  // the annotation gutter, while callout mode reserves a real label gutter each side
  // so callout text can never clip off-canvas.
  const showDimensions =
    !showCallouts &&
    (activeFinish === 'architectural-ink' ||
      (activeFinish === 'hand-rendered' && !fixedSize));
  const calloutGutter = isVeryCompact ? 118 : isCompact ? 138 : fixedSize ? 186 : 158;
  const sheetMargin = activeFinish === 'watercolor-sheet' ? 96 : 54;
  const marginLeft = showCallouts
    ? calloutGutter
    : showDimensions
      ? isVeryCompact
        ? 76
        : isCompact
          ? 88
          : fixedSize
            ? 128
            : 96
      : isCompact
        ? 40
        : sheetMargin;
  // Ink drafting overlay adds a right-hand datum column beyond the height
  // chain; reserve a real gutter for it so datum labels never cross the chain.
  const showDraftingOverlay = showCallouts || activeFinish === 'architectural-ink';
  const marginRight = showCallouts
    ? calloutGutter
    : showDimensions
      ? showDraftingOverlay
        ? isVeryCompact
          ? 158
          : isCompact
            ? 176
            : fixedSize
              ? 216
              : 204
        : isVeryCompact
          ? 96
          : isCompact
            ? 112
            : fixedSize
              ? 164
              : 122
      : isCompact
        ? 40
        : sheetMargin;
  // Top margin reserves the bay/OVERALL dimension chain zone below the
  // floating mode pill (pill bottom ≈46px) and above the highest element.
  const marginTop = showDimensions
    ? isCompact
      ? 88
      : fixedSize
        ? 86
        : 100
    : isCompact
      ? 46
      : fixedSize
        ? 44
        : 52;
  const marginBottom =
    (showDimensions ? (isCompact ? 96 : fixedSize ? 112 : 104) : isCompact ? 56 : fixedSize ? 64 : 50) +
    (showCompoundZoneStrip ? compoundStripH + 8 : 0);

  const availW = Math.max(80, size.width - marginLeft - marginRight);
  const availH = Math.max(120, size.height - marginTop - marginBottom);

  const highestElementTopInches = elements.reduce(
    (max, el) => Math.max(max, el.yInches + el.heightInches),
    model.totalHeightInches
  );
  const roofDragTopInches = isDraggingRoofElement
    ? model.parapetTopInches + 96
    : model.totalHeightInches;
  const displayTopInches = Math.max(
    model.totalHeightInches,
    highestElementTopInches,
    roofDragTopInches
  );

  // Canvas-max: fit includes elements placed outside the building area.
  const elMinLeft = elements.reduce((m, el) => Math.min(m, el.xInches), model.minLeftInches);
  const elMaxRight = elements.reduce((m, el) => Math.max(m, el.xInches + el.widthInches), model.maxRightInches);
  const extentLeftInches = Math.min(model.minLeftInches, elMinLeft);
  const extentWInches = Math.max(model.plotWidthInches, elMaxRight - extentLeftInches);
  const pxPerInch =
    fixedPxPerInch ??
    Math.min(availW / extentWInches, availH / displayTopInches);
  const pxPerFoot = pxPerInch * 12;

  const buildingW = model.plotWidthInches * pxPerInch;
  const buildingH = model.totalHeightInches * pxPerInch;
  const displayH = displayTopInches * pxPerInch;

  const buildingLeft = marginLeft + (availW - extentWInches * pxPerInch) / 2 - extentLeftInches * pxPerInch;
  const buildingRight = buildingLeft + buildingW;

  const groundY = marginTop + (availH + displayH) / 2;
  const xAt = (inchesFromLeft: number) =>
    buildingLeft + inchesFromLeft * pxPerInch;
  const yAt = (inchesAboveGround: number) =>
    groundY - inchesAboveGround * pxPerInch;
  const vanishX = buildingLeft + buildingW / 2;
  const horizonY = yAt(78);

  useImperativeHandle(
    ref,
    () => ({
      clientToElevation: (clientX: number, clientY: number) => {
        const svgEl = svgRef.current;
        if (!svgEl) {
          return { insideCanvas: false, xInches: 0, yInches: 0 };
        }
        const svgRect = svgEl.getBoundingClientRect();
        const visibleRect =
          scrollContainerRef.current?.getBoundingClientRect() ?? svgRect;
        const insideCanvas =
          clientX >= visibleRect.left &&
          clientX <= visibleRect.right &&
          clientY >= visibleRect.top &&
          clientY <= visibleRect.bottom;
        const scaleX = svgRect.width > 0 ? size.width / svgRect.width : 1;
        const scaleY = svgRect.height > 0 ? size.height / svgRect.height : 1;
        const localX = (clientX - svgRect.left) * scaleX;
        const localY = (clientY - svgRect.top) * scaleY;
        const xInches = (localX - buildingLeft) / pxPerInch;
        const yInches = (groundY - localY) / pxPerInch;
        return { insideCanvas, xInches, yInches };
      },
      getSvgElement: () => svgRef.current,
    }),
    [buildingLeft, groundY, pxPerInch, size.width, size.height]
  );

  const plinthTopY = yAt(model.plinthTopInches);
  const terraceY = yAt(model.terraceLevelInches);
  const parapetTopY = yAt(model.parapetTopInches);

  // v17.94 slab-cut: the notch/slant void is TRULY EMPTY on this
  // elevation — wall, slab band, parapet and building elements are
  // clipped out of it (blank background), only the return edge line
  // remains. Compound/gate elements (Pass 4/5) stay: they live in the
  // open gap. Bands are y-disjoint so one even-odd clip path is exact.
  const cutRectsIn: { x0: number; x1: number; y0: number; y1: number }[] = [];
  model.floors.forEach((floor, i) => {
    const axis = model.plotWidthInches;
    const wall = cutIntervalOnSide(floor, side, axis, axis);
    if (wall) cutRectsIn.push({ x0: wall.start, x1: wall.end, y0: i === 0 ? 0 : floor.floorLevelInches, y1: floor.ceilingLevelInches });
    const slab = slabCutIntervalOnSide(floor, model.floors[i + 1], side, axis, axis);
    if (slab) cutRectsIn.push({ x0: slab.start, x1: slab.end, y0: floor.ceilingLevelInches, y1: floor.slabTopInches });
    if (floor.isTopFloor && wall && model.parapetHeightInches > 0)
      cutRectsIn.push({ x0: wall.start, x1: wall.end, y0: model.terraceLevelInches, y1: model.parapetTopInches });
  });
  const hasCut = cutRectsIn.length > 0;
  const cutClipId = uid('footprint-cut-clip');
  const cutClipPathD = hasCut
    ? `M -20000 -20000 H 20000 V 20000 H -20000 Z ` + cutRectsIn.map((r) =>
        `M ${xAt(r.x0)} ${yAt(r.y1)} H ${xAt(r.x1)} V ${yAt(r.y0)} H ${xAt(r.x0)} Z`).join(' ')
    : '';
  const cutClip = hasCut ? `url(#${cutClipId})` : undefined;
  // Building elements sitting in the void: clipped above, warned here.
  const cutWarnings = hasCut
    ? visibleElements.filter((el) => !isCompoundElementKind(el.kind) && !isGroundForegroundEl(el) &&
        elementInCutZone(el, model.floors, side, model.plotWidthInches, model.plotWidthInches))
    : [];

  const elevationCenterX = (buildingLeft + buildingRight) / 2;
  const elevationCenterY = (parapetTopY + groundY) / 2;

  // Automatic architectural material/feature callouts for Reference-2 presentation mode
  const presentationCallouts = useMemo<ArchCalloutItem[]>(() => {
    if (!showCallouts || visibleElements.length === 0) return [];
    const seen = new Set<string>();
    const raw: ArchCalloutItem[] = [];
    const midX = buildingLeft + buildingW / 2;

    const rules: Array<{ test: RegExp; key: string; label: string }> = [
      { test: /charcoal-grid|acp-panel|cantilever-slab-leds/, key: 'acp', label: 'Dark Gray ACP Panel' },
      { test: /stacked-stone|travertine|random-rubble|sandstone-panel/, key: 'stone', label: 'Stone Veneer' },
      { test: /hpl-wood|wood-plank|wpc-wood|wood-slat-slit|entrance-wood-sconce/, key: 'teak', label: 'Warm Teak Cladding' },
      { test: /planter-box|planter-bed|tropical-plant/, key: 'planter', label: 'Concrete Planters' },
      { test: /car-porch|sectional-garage-door/, key: 'garage', label: 'Recessed Garage' },
      { test: /flush-grooved-door|royal-teak-door|pivot-door|^door$/, key: 'entry', label: 'Main Entrance' },
      { test: /frameless-glass-railing|glass-handrail-railing|glass-posts-railing|terrace-glass-planter-railing|frame-box-balcony|^balcony$/, key: 'balcony', label: 'Glass Balcony' },
      { test: /staircase-glazing/, key: 'stair-glass', label: 'Vertical Window Grid' },
    ];

    for (const rule of rules) {
      // Largest matching element = the one the label actually names.
      const candidates = visibleElements.filter((el) => rule.test.test(String(el.kind)));
      if (candidates.length === 0) continue;
      // Glass Balcony must land on the railing itself, not the frame-box
      // recess (arrow was hitting the arched window inside it).
      const preferred = rule.key === 'balcony'
        ? candidates.filter((c) => /railing/.test(String(c.kind)))
        : candidates;
      const pool = preferred.length ? preferred : candidates;
      const el = pool.reduce((a, b) =>
        b.widthInches * b.heightInches > a.widthInches * a.heightInches ? b : a
      );
      seen.add(rule.key);
      const cx = buildingLeft + (el.xInches + el.widthInches / 2) * pxPerInch;
      const side = cx <= midX ? 'left' : 'right';
      // Occlusion-aware target: sample the element and land the arrow on an
      // exposed part of the named material (not covered by a later element,
      // e.g. Stone Veneer strip partly hidden behind teak/balcony frames),
      // preferring the centre of the exposed area so the tip is unambiguous.
      const elIndex = visibleElements.indexOf(el);
      const occluders = visibleElements.slice(elIndex + 1).filter(
        (o) => !/railing|gate|jaali|louver|pergola|planter|plant|light|groove|slat|screen|fins/.test(String(o.kind))
      );
      let best = { fx: 0.5, fy: 0.62, score: -Infinity };
      for (let ix = 0; ix <= 8; ix++) {
        for (let iy = 0; iy <= 10; iy++) {
          const fx = 0.12 + (ix / 8) * 0.76;
          const fy = 0.1 + (iy / 10) * 0.8; // fraction from bottom
          const px = el.xInches + el.widthInches * fx;
          const py = el.yInches + el.heightInches * fy;
          const covered = occluders.some(
            (o) => px >= o.xInches && px <= o.xInches + o.widthInches && py >= o.yInches && py <= o.yInches + o.heightInches
          );
          const score =
            (covered ? -100 : 0) -
            Math.abs(fx - 0.42) * 2.2 -
            Math.abs(fy - 0.68) * 1.4;
          if (score > best.score) best = { fx, fy, score };
        }
      }
      const targetX = buildingLeft + (el.xInches + el.widthInches * best.fx) * pxPerInch;
      const targetY = groundY - (el.yInches + el.heightInches * best.fy) * pxPerInch;
      raw.push({ id: `co-${rule.key}`, label: rule.label, targetX, targetY, side });
    }
    // Label spacing is resolved in ArchCalloutLayer without moving targets,
    // so arrows always land on their named element and leaders never cross.

    return raw;
  }, [showCallouts, visibleElements, buildingLeft, buildingW, groundY, pxPerInch]);

  const titleBlockDate = useMemo(() => {
    try {
      return new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return '2026';
    }
  }, []);

  const applyZoom = useCallback(
    (targetZoom: number, focusClient?: { x: number; y: number }) => {
      if (fixedSize) return;
      // NaN/Infinity guard: never let a corrupt zoom poison scroll math.
      if (!Number.isFinite(targetZoom)) return;
      if (
        focusClient &&
        (!Number.isFinite(focusClient.x) || !Number.isFinite(focusClient.y))
      ) {
        focusClient = undefined;
      }
      const current = Number.isFinite(zoomRef.current) ? zoomRef.current : 1;
      const clamped = Math.min(
        MAX_ZOOM,
        Math.max(MIN_ZOOM, Math.round(targetZoom * 100) / 100)
      );
      if (clamped === current) return;

      const scrollEl = scrollContainerRef.current;
      if (clamped > 1 && scrollEl) {
        const rect = scrollEl.getBoundingClientRect();
        const ox = focusClient
          ? focusClient.x - rect.left
          : scrollEl.clientWidth / 2;
        const oy = focusClient
          ? focusClient.y - rect.top
          : scrollEl.clientHeight / 2;
        pendingScrollRef.current =
          current <= 1 && !focusClient
            ? { fx: elevationCenterX, fy: elevationCenterY }
            : {
                fx: (scrollEl.scrollLeft + ox) / current,
                fy: (scrollEl.scrollTop + oy) / current,
                ox,
                oy,
              };
      } else {
        pendingScrollRef.current = null;
      }
      zoomRef.current = clamped;
      setZoom(clamped);
    },
    [fixedSize, elevationCenterX, elevationCenterY]
  );

  const zoomButtonProps = (dir: 1 | -1) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
    },
    onClick: (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      applyZoom(zoomRef.current + dir * ZOOM_STEP);
    },
  });

  const handleZoomFit = useCallback(() => {
    if (fixedSize) return;
    pendingScrollRef.current = null;
    if (zoom !== 1) {
      setZoom(1);
    } else if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollLeft = 0;
      scrollContainerRef.current.scrollTop = 0;
      setScrollPos({ left: 0, top: 0 });
    }
  }, [fixedSize, zoom]);

  applyZoomStepRef.current = (direction: 1 | -1) => {
    applyZoom(zoomRef.current + direction * ZOOM_STEP);
  };
  // Shortcut commands (v17.16): Z zoom, F fit, P pan arrows.
  useEffect(() => {
    const onZoom = (e: Event) => applyZoomStepRef.current(((e as CustomEvent).detail as number) >= 0 ? 1 : -1);
    const onFit = () => handleZoomFit();
    const onPan = (e: Event) => {
      const d = (e as CustomEvent).detail as { dx: number; dy: number };
      scrollContainerRef.current?.scrollBy({ left: d.dx, top: d.dy });
    };
    window.addEventListener('facade-zoom-step', onZoom);
    window.addEventListener('facade-zoom-fit', onFit);
    window.addEventListener('facade-pan', onPan);
    return () => {
      window.removeEventListener('facade-zoom-step', onZoom);
      window.removeEventListener('facade-zoom-fit', onFit);
      window.removeEventListener('facade-pan', onPan);
    };
  }, [handleZoomFit]);

  useLayoutEffect(() => {
    if (fixedSize) return;
    const scrollEl = scrollContainerRef.current;
    if (!scrollEl) return;

    if (zoom <= 1) {
      scrollEl.scrollLeft = 0;
      scrollEl.scrollTop = 0;
      pendingScrollRef.current = null;
      setScrollPos({ left: 0, top: 0 });
      return;
    }

    const pending = pendingScrollRef.current;
    if (!pending) {
      setScrollPos({ left: scrollEl.scrollLeft, top: scrollEl.scrollTop });
      return;
    }
    pendingScrollRef.current = null;

    const maxLeft = Math.max(0, scrollEl.scrollWidth - scrollEl.clientWidth);
    const maxTop = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
    const nextLeft = Math.round(
      pending.fx * zoom - (pending.ox ?? scrollEl.clientWidth / 2)
    );
    const nextTop = Math.round(
      pending.fy * zoom - (pending.oy ?? scrollEl.clientHeight / 2)
    );

    const clampedLeft = Math.max(0, Math.min(maxLeft, nextLeft));
    const clampedTop = Math.max(0, Math.min(maxTop, nextTop));
    scrollEl.scrollLeft = clampedLeft;
    scrollEl.scrollTop = clampedTop;
    setScrollPos({ left: clampedLeft, top: clampedTop });
  }, [fixedSize, zoom]);

  useEffect(() => {
    if (fixedSize) return;
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      if (e.deltaY === 0) return;

      const now = performance.now();
      const acc = wheelAccumRef.current;
      if (now - acc.lastTime > 180) {
        acc.sum = 0;
      }
      acc.lastTime = now;
      acc.sum += e.deltaY;

      if (Math.abs(acc.sum) >= 40) {
        const direction: 1 | -1 = acc.sum < 0 ? 1 : -1;
        acc.sum = 0;
        applyZoomStepRef.current(direction);
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [fixedSize]);

  const plinthPx = groundY - plinthTopY;
  const parapetPx = terraceY - parapetTopY;
  const floorToFloorPx = FLOOR_TO_FLOOR_INCHES * pxPerInch;

  const minGroundLeftX = isVeryCompact ? 58 : isCompact ? 64 : 74;
  const desiredExtendLeft = isCompact ? 24 : 52;
  const groundLineLeft = Math.max(
    minGroundLeftX,
    buildingLeft - desiredExtendLeft
  );
  const groundExtendRight = isCompact ? 14 : 24;
  const groundLineRight = buildingRight + groundExtendRight;

  const innerDimX = buildingRight + (isVeryCompact ? 22 : isCompact ? 28 : 42);
  const outerDimX =
    buildingRight +
    (showDraftingOverlay
      ? isVeryCompact
        ? 62
        : isCompact
          ? 74
          : 102
      : isVeryCompact
        ? 66
        : isCompact
          ? 78
          : 118);
  // Datum column sits clear of the outer height chain + its label box.
  const datumX =
    buildingRight +
    (showDraftingOverlay && showDimensions
      ? isVeryCompact
        ? 100
        : isCompact
          ? 114
          : 146
      : 18);

  const widthDimY =
    groundY +
    (isCompact ? 30 : 36) +
    (showCompoundZoneStrip ? compoundStripH + 8 : 0);

  const gridStepFeet = pxPerFoot >= 18 ? 1 : pxPerFoot >= 7 ? 5 : 10;
  const gridStepPx = gridStepFeet * pxPerFoot;

  const verticalGridLines: number[] = [];
  if (gridStepPx >= 12) {
    for (let x = buildingLeft; x >= 12; x -= gridStepPx) {
      verticalGridLines.push(x);
    }
    for (
      let x = buildingLeft + gridStepPx;
      x <= size.width - 12;
      x += gridStepPx
    ) {
      verticalGridLines.push(x);
    }
  }

  const horizontalGridLines: number[] = [];
  if (gridStepPx >= 12) {
    for (let y = groundY; y >= 12; y -= gridStepPx) {
      horizontalGridLines.push(y);
    }
    for (
      let y = groundY + gridStepPx;
      y <= size.height - 32;
      y += gridStepPx
    ) {
      horizontalGridLines.push(y);
    }
  }

  const plinthLabelMinGap = 15;
  const plinthLabelY =
    groundY - plinthTopY < plinthLabelMinGap
      ? groundY - plinthLabelMinGap
      : plinthTopY;

  const parapetLabelMinGap = 15;
  const parapetLabelY =
    terraceY - parapetTopY < parapetLabelMinGap
      ? terraceY - parapetLabelMinGap
      : parapetTopY;

  const plinthDimMidY = (groundY + plinthTopY) / 2;
  const plinthDimTight = plinthPx < 16;

  const parapetDimMidY = (terraceY + parapetTopY) / 2;
  const parapetDimTight = parapetPx < 16;

  const scaleBarFeet = pickScaleBarFeet(pxPerFoot);
  const scaleBarPx = scaleBarFeet * pxPerFoot;

  const totalHeightLabel = formatInches(model.totalHeightInches);
  const plotWidthLabel = formatFeetToFeetInches(model.plotWidthFeet);

  const labelFontSize = isVeryCompact ? 9.5 : isCompact ? 10 : 11;
  const primaryDimFontSize = isVeryCompact ? 11 : isCompact ? 11.5 : 12.5;
  const showInnerChain = size.width >= 320;

  // --- Touch gestures (pinch / pan / double-tap) -------------------------
  const cancelElementInteraction = () => {
    const active = interactionRef.current;
    if (!active) return;
    interactionRef.current = null;
    setActiveGuides({ vertical: null, horizontal: null });
    setLiveBadge(null);
    if (active.groupOrig) {
      for (const o of active.groupOrig) {
        onUpdateElement(
          o.id,
          { xInches: o.x, yInches: o.y },
          { skipHistory: true }
        );
      }
    } else {
      onUpdateElement(
        active.elementId,
        {
          xInches: active.origX,
          yInches: active.origY,
          widthInches: active.origW,
          heightInches: active.origH,
        },
        { skipHistory: true }
      );
    }
  };

  const gesturePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (fixedSize) return;
    const g = gestureRef.current;
    g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    g.starts.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      time: performance.now(),
    });
    if (g.pointers.size === 2) {
      cancelElementInteraction();
      g.pan = null;
      const [a, b] = [...g.pointers.values()];
      g.pinch = {
        startDist: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)),
        startZoom: zoomRef.current,
      };
    }
  };

  const gesturePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (fixedSize) return;
    const g = gestureRef.current;
    if (!g.pointers.has(e.pointerId)) return;
    g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g.pinch && g.pointers.size >= 2) {
      const [a, b] = [...g.pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      applyZoom((g.pinch.startZoom * dist) / g.pinch.startDist, {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
      });
      return;
    }
    const pan = g.pan;
    if (pan && pan.id === e.pointerId && g.pointers.size === 1) {
      const dx = e.clientX - pan.lastX;
      const dy = e.clientY - pan.lastY;
      if (Math.hypot(e.clientX - pan.startX, e.clientY - pan.startY) > 4) {
        pan.moved = true;
      }
      pan.lastX = e.clientX;
      pan.lastY = e.clientY;
      const scrollEl = scrollContainerRef.current;
      if (pan.moved && scrollEl && zoomRef.current > 1) {
        scrollEl.scrollLeft -= dx;
        scrollEl.scrollTop -= dy;
      }
    }
  };

  const gesturePointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    const wasPinch = g.pinch !== null;
    g.pointers.delete(e.pointerId);
    if (g.pointers.size < 2) g.pinch = null;
    const start = g.starts.get(e.pointerId);
    g.starts.delete(e.pointerId);
    const pan = g.pan;
    if (pan && pan.id === e.pointerId) g.pan = null;
    {
      const quick =
        !wasPinch &&
        e.pointerType !== 'mouse' &&
        start !== undefined &&
        performance.now() - start.time < 350 &&
        Math.hypot(e.clientX - start.x, e.clientY - start.y) < 12 &&
        (!pan || !pan.moved);
      if (quick && e.pointerType !== 'mouse') {
        const now = performance.now();
        const last = g.lastTap;
        if (
          last &&
          now - last.time < 450 &&
          Math.hypot(e.clientX - last.x, e.clientY - last.y) < 48
        ) {
          g.lastTap = null;
          applyZoom(zoomRef.current > 1.05 ? 1 : 2, {
            x: e.clientX,
            y: e.clientY,
          });
        } else {
          g.lastTap = { time: now, x: e.clientX, y: e.clientY };
        }
      }
    }
  };

  // Pointer handlers for moving & resizing placed elements
  const startMove = (
    e: ReactPointerEvent<SVGGElement>,
    element: FacadeElement
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (gestureRef.current.pinch || gestureRef.current.pointers.size > 1)
      return;
    e.stopPropagation();

    if (editingLabelId && editingLabelId !== element.id) {
      commitInlineLabel();
    }

    if (e.shiftKey) {
      onSelectElement(element.id, { shiftKey: true });
    } else if (!selectedIdSet.has(element.id)) {
      onSelectElement(element.id);
    }
    if (isLayerLocked(lockedLayers, getElementLayer(element.kind))) return;
    e.currentTarget.setPointerCapture(e.pointerId);

    const groupExpandedIds = expandGroupSelection(elements, [element.id]);
    const groupMembers = groupExpandedIds.length > 1
      ? elements.filter((el) => groupExpandedIds.includes(el.id))
      : e.shiftKey
      ? selectedIdSet.has(element.id)
        ? elements.filter(
            (el) => selectedIdSet.has(el.id) && el.id !== element.id
          )
        : [...elements.filter((el) => selectedIdSet.has(el.id)), element]
      : selectedIdSet.has(element.id)
        ? elements.filter((el) => selectedIdSet.has(el.id))
        : [element];

    interactionRef.current = {
      mode: 'move',
      elementId: element.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: element.xInches,
      origY: element.yInches,
      origW: element.widthInches,
      origH: element.heightInches,
      groupOrig: groupMembers.map((el) => ({
        id: el.id,
        x: el.xInches,
        y: el.yInches,
        w: el.widthInches,
        h: el.heightInches,
      })),
      startPxPerInch: pxPerInch * effectiveZoom,
      hasMoved: false,
      historyRecorded: false,
    };
  };

  const startResize = (
    e: ReactPointerEvent<SVGGElement>,
    element: FacadeElement,
    corner: ResizeCorner
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (gestureRef.current.pinch || gestureRef.current.pointers.size > 1)
      return;
    e.stopPropagation();

    if (editingLabelId) {
      commitInlineLabel();
    }

    if (isLayerLocked(lockedLayers, getElementLayer(element.kind))) return;
    e.currentTarget.setPointerCapture(e.pointerId);

    interactionRef.current = {
      mode: 'resize',
      elementId: element.id,
      corner,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: element.xInches,
      origY: element.yInches,
      origW: element.widthInches,
      origH: element.heightInches,
      startPxPerInch: pxPerInch * effectiveZoom,
      hasMoved: false,
      historyRecorded: false,
    };
  };

  const handleElementPointerMove = (e: ReactPointerEvent<SVGGElement>) => {
    const active = interactionRef.current;
    if (!active || active.pointerId !== e.pointerId) return;

    const dxPx = e.clientX - active.startClientX;
    const dyPx = e.clientY - active.startClientY;

    if (!active.hasMoved && Math.hypot(dxPx, dyPx) < 3) {
      return;
    }
    active.hasMoved = true;

    const dxInches = dxPx / active.startPxPerInch;
    const dyInches = -dyPx / active.startPxPerInch;

    const target = elements.find((item) => item.id === active.elementId);
    if (!target) return;

    if (active.mode === 'move') {
      let snappedX = snapInches(active.origX + dxInches, snapEnabled);
      let snappedY = snapInches(active.origY + dyInches, snapEnabled);
      if (snapEnabled) {
        const GUIDE_TOL = 6;
        const xCandidates: number[] = [0, model.plotWidthInches];
        const yCandidates: number[] = [
          0,
          model.terraceLevelInches,
          model.parapetTopInches,
          ...model.floors.map((f) => f.floorLevelInches),
        ];
        for (const other of visibleElements) {
          if (other.id === active.elementId) continue;
          xCandidates.push(
            other.xInches,
            other.xInches + other.widthInches,
            other.xInches + other.widthInches / 2
          );
          yCandidates.push(
            other.yInches,
            other.yInches + other.heightInches,
            other.yInches + other.heightInches / 2
          );
        }
        let guideX: number | null = null;
        let bestX = GUIDE_TOL + 1;
        for (const c of xCandidates) {
          for (const edge of [
            snappedX,
            snappedX + active.origW,
            snappedX + active.origW / 2,
          ]) {
            const d = Math.abs(edge - c);
            if (d < bestX) {
              bestX = d;
              guideX = c;
              if (edge === snappedX) snappedX = c;
              else if (edge === snappedX + active.origW)
                snappedX = c - active.origW;
              else snappedX = c - active.origW / 2;
            }
          }
        }
        let guideY: number | null = null;
        let bestY = GUIDE_TOL + 1;
        for (const c of yCandidates) {
          for (const edge of [
            snappedY,
            snappedY + active.origH,
            snappedY + active.origH / 2,
          ]) {
            const d = Math.abs(edge - c);
            if (d < bestY) {
              bestY = d;
              guideY = c;
              if (edge === snappedY) snappedY = c;
              else if (edge === snappedY + active.origH)
                snappedY = c - active.origH;
              else snappedY = c - active.origH / 2;
            }
          }
        }
        setActiveGuides({ vertical: guideX, horizontal: guideY });
      }
      const clamped = clampElementPosition(
        snappedX,
        snappedY,
        active.origW,
        active.origH,
        model,
        target.kind
      );
      if (
        !active.historyRecorded &&
        (clamped.xInches !== active.origX || clamped.yInches !== active.origY)
      ) {
        active.historyRecorded = true;
        onBeginHistoryBatch?.();
      }
      const groupBase = active.groupOrig ?? [
        {
          id: active.elementId,
          x: active.origX,
          y: active.origY,
          w: active.origW,
          h: active.origH,
        },
      ];
      const group = groupBase.some((m) => m.id === active.elementId)
        ? groupBase
        : [
            ...groupBase,
            {
              id: active.elementId,
              x: active.origX,
              y: active.origY,
              w: active.origW,
              h: active.origH,
            },
          ];
      const deltaX = clamped.xInches - active.origX;
      const deltaY = clamped.yInches - active.origY;
      for (const member of group) {
        const memberEl = elements.find((item) => item.id === member.id);
        if (!memberEl) continue;
        if (member.id === active.elementId) {
          onUpdateElement(
            member.id,
            { xInches: clamped.xInches, yInches: clamped.yInches },
            { skipHistory: true }
          );
          continue;
        }
        const memberClamped = clampElementPosition(
          member.x + deltaX,
          member.y + deltaY,
          member.w,
          member.h,
          model,
          memberEl.kind
        );
        onUpdateElement(
          member.id,
          { xInches: memberClamped.xInches, yInches: memberClamped.yInches },
          { skipHistory: true }
        );
      }

      const isAboveTerrace = clamped.yInches >= model.terraceLevelInches;
      const floor = findElementFloor(model, clamped.yInches, active.origH);
      const sill = clamped.yInches - floor.floorLevelInches;
      setLiveBadge({
        x: xAt(clamped.xInches + active.origW / 2),
        y: yAt(clamped.yInches + active.origH) - 12,
        text: isAboveTerrace
          ? `Left ${formatInches(clamped.xInches)} · ${formatDatumLevel(clamped.yInches)} GL`
          : `Left ${formatInches(clamped.xInches)} · Sill ${formatInches(sill)}`,
      });
    } else if (active.mode === 'dynamic' && active.grip) {
      if (!active.historyRecorded) {
        active.historyRecorded = true;
        onBeginHistoryBatch?.();
      }
      if (active.grip === 'array') {
        const next = clampDynamicArray((active.origValue ?? 1) + dxPx / 36);
        onUpdateElement(active.elementId, { dynamicArray: next }, { skipHistory: true });
        setLiveBadge({
          x: xAt(target.xInches + target.widthInches / 2),
          y: yAt(target.yInches + target.heightInches) - 12,
          text: `▦ Array ×${next}`,
        });
      } else {
        const primary = getDynamicParams(target.kind).find((d) => d.primary);
        if (primary) {
          const range = primary.max - primary.min;
          const next = getDynamicValue(
            { ...target, ...patchForDynamic(target, primary, (active.origValue ?? primary.min) + (dxPx / 140) * range) },
            primary
          );
          onUpdateElement(active.elementId, patchForDynamic(target, primary, next), { skipHistory: true });
          setLiveBadge({
            x: xAt(target.xInches + target.widthInches / 2),
            y: yAt(target.yInches + target.heightInches) - 12,
            text: `◆ ${primary.label}: ${next}${primary.unit}`,
          });
        }
      }
    } else if (active.mode === 'resize' && active.corner) {
      const def = getElementDefinition(target.kind);
      const maxTopInches = getMaxElevationTopInches(model, target.kind);
      const origLeft = active.origX;
      const origRight = active.origX + active.origW;
      const origBottom = active.origY;
      const origTop = active.origY + active.origH;

      let nextLeft = origLeft;
      let nextRight = origRight;
      let nextBottom = origBottom;
      let nextTop = origTop;

      const c = active.corner;
      if (c === 'nw' || c === 'sw') {
        const candidate = snapInches(origLeft + dxInches, snapEnabled);
        nextLeft = Math.max(
          0,
          Math.min(origRight - def.minWidthInches, candidate)
        );
      }
      if (c === 'ne' || c === 'se') {
        const candidate = snapInches(origRight + dxInches, snapEnabled);
        nextRight = Math.min(
          model.plotWidthInches,
          Math.max(origLeft + def.minWidthInches, candidate)
        );
      }
      if (c === 'sw' || c === 'se') {
        const candidate = snapInches(origBottom + dyInches, snapEnabled);
        nextBottom = Math.max(
          0,
          Math.min(origTop - def.minHeightInches, candidate)
        );
      }
      if (c === 'nw' || c === 'ne') {
        const candidate = snapInches(origTop + dyInches, snapEnabled);
        nextTop = Math.min(
          maxTopInches,
          Math.max(origBottom + def.minHeightInches, candidate)
        );
      }

      const nextW = Math.round(nextRight - nextLeft);
      const nextH = Math.round(nextTop - nextBottom);
      const roundedX = Math.round(nextLeft);
      const roundedY = Math.round(nextBottom);

      if (
        !active.historyRecorded &&
        (roundedX !== active.origX ||
          roundedY !== active.origY ||
          nextW !== active.origW ||
          nextH !== active.origH)
      ) {
        active.historyRecorded = true;
        onBeginHistoryBatch?.();
      }

      onUpdateElement(
        active.elementId,
        {
          xInches: roundedX,
          yInches: roundedY,
          widthInches: nextW,
          heightInches: nextH,
        },
        { skipHistory: true }
      );

      setLiveBadge({
        x: xAt(nextLeft + nextW / 2),
        y: yAt(nextTop) - 12,
        text: `${formatInches(nextW)} × ${formatInches(nextH)}`,
      });
    }
  };

  const handleElementPointerUp = (e: ReactPointerEvent<SVGGElement>) => {
    const active = interactionRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    interactionRef.current = null;
    setLiveBadge(null);
    setActiveGuides({ vertical: null, horizontal: null });
  };

  // Dynamic-block grips (v17.70): ◆ stretch drags the primary parameter,
  // ▦ array drags repeat count; ▶/⇋ are click grips handled inline.
  const startDynamicGrip = (
    e: ReactPointerEvent<SVGGElement>,
    element: FacadeElement,
    grip: 'stretch' | 'array'
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    if (isLayerLocked(lockedLayers, getElementLayer(element.kind))) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const primary = getDynamicParams(element.kind).find((d) => d.primary);
    interactionRef.current = {
      mode: 'dynamic',
      grip,
      elementId: element.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: element.xInches,
      origY: element.yInches,
      origW: element.widthInches,
      origH: element.heightInches,
      origValue: grip === 'array'
        ? clampDynamicArray(element.dynamicArray ?? 1)
        : primary ? getDynamicValue(element, primary) : 0,
      startPxPerInch: pxPerInch * effectiveZoom,
      hasMoved: false,
      historyRecorded: false,
    };
  };

  const handleDoubleClickElement = (
    e: React.MouseEvent,
    element: FacadeElement
  ) => {
    e.stopPropagation();
    onSelectElement(element.id);
    setEditingLabelId(element.id);
    setEditingLabelValue(element.label);
  };

  const commitInlineLabel = () => {
    if (!editingLabelId) return;
    const target = elements.find((el) => el.id === editingLabelId);
    if (target) {
      const def = getElementDefinition(target.kind);
      const trimmed = editingLabelValue.trim();
      if (!trimmed) {
        onUpdateElement(target.id, {
          label: def.name,
          isCustomLabel: false,
        });
      } else {
        onUpdateElement(target.id, {
          label: trimmed,
          isCustomLabel: trimmed !== def.name,
        });
      }
    }
    setEditingLabelId(null);
  };

  const cancelInlineLabel = () => {
    setEditingLabelId(null);
  };

  const selectedElement = selectedId
    ? elements.find((el) => el.id === selectedId) ?? null
    : null;

  const editingElement = editingLabelId
    ? elements.find((el) => el.id === editingLabelId) ?? null
    : null;

  const zoomedW = Math.round(size.width * effectiveZoom);
  const zoomedH = Math.round(size.height * effectiveZoom);
  const zoomPercent = Math.round(effectiveZoom * 100);

  const stageW = fixedSize ? size.width : Math.max(size.width, zoomedW);
  const stageH = fixedSize ? size.height : Math.max(size.height, zoomedH);
  const svgOffsetX = (stageW - zoomedW) / 2 - scrollPos.left;
  const svgOffsetY = (stageH - zoomedH) / 2 - scrollPos.top;

  const screenPxPerInch = pxPerInch * effectiveZoom;
  const screenPxPerFoot = pxPerFoot * effectiveZoom;
  const { majorFeet: rulerMajorFeet, minorInches: rulerMinorInches } =
    pickRulerSteps(screenPxPerFoot);
  const rulerMajorInches = rulerMajorFeet * 12;

  const rulerXAt = (xInches: number) =>
    svgOffsetX + (buildingLeft + xInches * pxPerInch) * effectiveZoom;
  const rulerYAt = (yInches: number) =>
    svgOffsetY + (groundY - yInches * pxPerInch) * effectiveZoom;

  const topRulerTicks: Array<{
    inches: number;
    pos: number;
    level: 'major' | 'foot' | 'half' | 'minor';
  }> = [];
  const leftRulerTicks: Array<{
    inches: number;
    pos: number;
    level: 'major' | 'foot' | 'half' | 'minor';
  }> = [];

  if (!fixedSize && screenPxPerInch > 0 && rulerMinorInches > 0) {
    const minVisXIn =
      Math.floor(
        (-svgOffsetX / effectiveZoom - buildingLeft) /
          pxPerInch /
          rulerMinorInches
      ) * rulerMinorInches;
    const maxVisXIn =
      Math.ceil(
        ((size.width - svgOffsetX) / effectiveZoom - buildingLeft) /
          pxPerInch /
          rulerMinorInches
      ) * rulerMinorInches;
    const xCount = Math.min(
      1800,
      Math.max(0, Math.floor((maxVisXIn - minVisXIn) / rulerMinorInches) + 1)
    );
    for (let i = 0; i < xCount; i++) {
      const inches = minVisXIn + i * rulerMinorInches;
      const pos = rulerXAt(inches);
      if (pos < -24 || pos > size.width + 24) continue;
      const isMajor = inches % rulerMajorInches === 0;
      const isFoot = !isMajor && inches % 12 === 0;
      const isHalf = !isMajor && !isFoot && inches % 6 === 0;
      topRulerTicks.push({
        inches,
        pos,
        level: isMajor ? 'major' : isFoot ? 'foot' : isHalf ? 'half' : 'minor',
      });
    }

    const maxVisYIn =
      Math.ceil(
        (groundY - -svgOffsetY / effectiveZoom) / pxPerInch / rulerMinorInches
      ) * rulerMinorInches;
    const minVisYIn =
      Math.floor(
        (groundY - (size.height - svgOffsetY) / effectiveZoom) /
          pxPerInch /
          rulerMinorInches
      ) * rulerMinorInches;
    const yCount = Math.min(
      1800,
      Math.max(0, Math.floor((maxVisYIn - minVisYIn) / rulerMinorInches) + 1)
    );
    for (let i = 0; i < yCount; i++) {
      const inches = minVisYIn + i * rulerMinorInches;
      const pos = rulerYAt(inches);
      if (pos < -24 || pos > size.height + 24) continue;
      const isMajor = inches % rulerMajorInches === 0;
      const isFoot = !isMajor && inches % 12 === 0;
      const isHalf = !isMajor && !isFoot && inches % 6 === 0;
      leftRulerTicks.push({
        inches,
        pos,
        level: isMajor ? 'major' : isFoot ? 'foot' : isHalf ? 'half' : 'minor',
      });
    }
  }

  const handleViewportPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (fixedSize) return;
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const svgRect = svgEl.getBoundingClientRect();
    const scaleX = svgRect.width > 0 ? size.width / svgRect.width : 1;
    const scaleY = svgRect.height > 0 ? size.height / svgRect.height : 1;
    const localX = (e.clientX - svgRect.left) * scaleX;
    const localY = (e.clientY - svgRect.top) * scaleY;
    const rawXInches = (localX - buildingLeft) / pxPerInch;
    const rawYInches = (groundY - localY) / pxPerInch;
    if (coordXRef.current) coordXRef.current.textContent = formatSignedFeetInches(Math.round(rawXInches));
    if (coordYRef.current) coordYRef.current.textContent = formatSignedFeetInches(Math.round(rawYInches));
    const rx = rulerXAt(rawXInches);
    if (topCursorRef.current) {
      if (rx >= 0 && rx <= size.width) {
        topCursorRef.current.style.display = '';
        topCursorRef.current.setAttribute('transform', `translate(${rx.toFixed(1)}, 0)`);
      } else topCursorRef.current.style.display = 'none';
    }
    const ry = rulerYAt(rawYInches);
    if (leftCursorRef.current) {
      if (ry >= 0 && ry <= size.height) {
        leftCursorRef.current.style.display = '';
        leftCursorRef.current.setAttribute('transform', `translate(0, ${ry.toFixed(1)})`);
      } else leftCursorRef.current.style.display = 'none';
    }
  };

  const handleViewportPointerLeave = () => {
    if (fixedSize) return;
    if (coordXRef.current) coordXRef.current.textContent = '—';
    if (coordYRef.current) coordYRef.current.textContent = '—';
    if (topCursorRef.current) topCursorRef.current.style.display = 'none';
    if (leftCursorRef.current) leftCursorRef.current.style.display = 'none';
  };

  const plotBandLeft = rulerXAt(0);
  const plotBandRight = rulerXAt(model.plotWidthInches);
  const heightBandTop = rulerYAt(model.totalHeightInches);
  const heightBandBottom = rulerYAt(0);

  // Shared standard-element renderer (Gemini Part 4): Pass 2 building,
  // Pass 4 compound and Pass 5 ground-foreground all reuse it.
  const renderStandardElement = (el: FacadeElement) => {
      const ex = xAt(el.xInches);
      const ey = yAt(el.yInches + el.heightInches);
      const ew = el.widthInches * pxPerInch;
      const eh = el.heightInches * pxPerInch;
      const isSelected = selectedIdSet.has(el.id);
      const showCanvasLabel =
        el.isCustomLabel && editingLabelId !== el.id && ew >= 24;
      const elColor = el.color ?? DEFAULT_ELEMENT_COLOR;
      const elDepthOn = elementDepthOn(depthOn, el.depthOverride);
      const depthVal = elDepthOn
        ? (el.depthShadow ?? getDefaultDepthForKind(el.kind))
        : 0;
      // An explicit materialFinish (exposed-brick, terracotta, wood-teak…)
      // must route to its pattern even when the kind is not in the generic
      // texture-overlay list — forcing 'smooth' here killed Wave-1 routing.
      const elTextureFinish: WallFinish =
        getMaterialSwatchById(el.materialFinish)?.finish ??
        (supportsMaterialTextureOverlay(el.kind)
          ? (findMaterialSwatchByHex(elColor)?.finish ?? 'smooth')
          : 'smooth');

      const isNested = /window|glazing|glass-slider|door/.test(el.kind) && visibleElements.some(other =>
        /balcony/.test(other.kind) &&
        el.xInches >= other.xInches - 4 &&
        el.xInches + el.widthInches <= other.xInches + other.widthInches + 4 &&
        el.yInches >= other.yInches - 4 &&
        el.yInches + el.heightInches <= other.yInches + other.heightInches + 4
      );
      const effectiveRecessDepth = !elDepthOn ? 0 : isNested ? Math.min(el.recessDepthInches ?? 6, 6) : el.recessDepthInches;
      const suppressWoodSoffit = isNested;
      const suppressLeds = isNested;
      const focalPx = Math.max(1600, buildingW * 4.2);
      const isOnSetbackFloor = el.yInches >= model.terraceLevelInches || model.floors.some(f => el.yInches >= f.floorLevelInches && el.yInches < f.ceilingLevelInches && f.frontSetbackInches > 0);

      return (
        <g
          key={el.id}
          data-depth-flat={elDepthOn ? 'false' : 'true'}
          data-element-kind={el.kind}
          style={{ cursor: 'move', touchAction: 'none' }}
          onPointerDown={(e) => startMove(e, el)}
          onPointerMove={handleElementPointerMove}
          onPointerUp={handleElementPointerUp}
          onPointerCancel={handleElementPointerUp}
          onDoubleClick={(e) => handleDoubleClickElement(e, el)}
        >
          {depthVal > 18 && ew > 14 && eh > 14 && (() => { const pr = getElementArchProfile(el.kind, el.style); return pr.castsShadow && pr.role !== 'botanical' && pr.role !== 'open-screen'; })() && (
            <rect data-soft-cast-shadow="true" pointerEvents="none"
              x={ex + Math.min(14, depthVal * 0.10) * (shadowSide === 'left' ? -1 : 1)}
              y={ey + eh - 2}
              width={ew}
              height={Math.min(26, 5 + depthVal * 0.22)}
              fill={archSvgUrl(uid, 'arch-soft-cast')} />
          )}
          {/* Premium rebuild carries its own backdrop/recess/shadow. */}
          {!(premiumOn && el.kind === 'window') && (
          <ArchElementDepthBackdrop
            kind={el.kind}
            style={el.style}
            x={ex}
            y={ey}
            width={ew}
            height={eh}
            pxPerInch={pxPerInch}
            color={elColor}
            explicitFinish={elTextureFinish}
            depthShadow={depthVal}
            mode={activeFinish}
            sunSettings={activeSun}
            hideSoffitLeds={hasSlabLeds}
            vanishX={vanishX}
            horizonY={horizonY}
          />
          )}
          <g
            data-arch-element-body="true"
            data-arch-role={getElementArchProfile(el.kind, el.style).role}
            transform={
              el.mirrored || el.flippedVertical
                ? elementFlipTransform(el, ex, ey, ew, eh)
                : undefined
            }
          >
            {renderUpgradedElementBody(
              el,
              ex,
              ey,
              ew,
              eh,
              pxPerInch,
              isClayMode ? '#FFFFFF' : elColor,
              activeFinish,
              isPresentationSheet,
              activeSun,
              sunFromLeft,
              vanishX,
              horizonY,
              focalPx,
              effectiveRecessDepth,
              suppressWoodSoffit,
              suppressLeds,
              svgIdPrefix,
              premiumOn
            )}
          </g>
          {/* Hero elements carry their own textures/glass/recess shading;
              skip the generic overlay so nothing double-applies — except
              Ref9 screen/shutter heroes, which have no Wave-1 pattern fill
              of their own and need the overlay texture pass. */}
          {!(premiumOn && el.kind === 'window') && (!willRenderHeroElement(el) ||
            ((el.kind === 'timber-louver-shutters' ||
              el.kind === 'geometric-laser-screen' ||
              el.kind === 'perforated-metal-screen') &&
              isWave1PatternKind(el.kind, elColor, elTextureFinish, activeFinish))) && (
          <ArchElementDepthOverlay
            kind={el.kind}
            style={el.style}
            x={ex}
            y={ey}
            width={ew}
            height={eh}
            pxPerInch={pxPerInch}
            color={elColor}
            explicitFinish={elTextureFinish}
            depthShadow={depthVal}
            mode={activeFinish}
            sunSettings={activeSun}
            vanishX={vanishX}
            horizonY={horizonY}
            isOnSetbackFloor={isOnSetbackFloor}
          />
          )}

          <DynamicOverlay el={el} x={ex} y={ey} width={ew} height={eh} />
          {/* Hit target for thin architectural strips, grooves & lights */}
          <rect
            x={Math.min(ex, ex + ew / 2 - 8)}
            y={Math.min(ey, ey + eh / 2 - 8)}
            width={Math.max(ew, 16)}
            height={Math.max(eh, 16)}
            fill="transparent"
          />

          {showCanvasLabel && (
            <g pointerEvents="none">
              {(() => {
                const textWidth = Math.min(
                  Math.max(46, el.label.length * 6.2 + 10),
                  Math.max(ew + 36, 120)
                );
                const labelCenterX = ex + ew / 2;
                const insideElement = eh >= 26;
                const labelCenterY = insideElement
                  ? ey + eh / 2
                  : ey - 9;

                return (
                  <>
                    <rect
                      x={labelCenterX - textWidth / 2}
                      y={labelCenterY - 8}
                      width={textWidth}
                      height={16}
                      rx={2}
                      fill="#FFFFFF"
                      fillOpacity={0.92}
                      stroke={isSelected ? '#1D4ED8' : '#D9CEBB'}
                      strokeWidth="0.75"
                    />
                    <text
                      x={labelCenterX}
                      y={labelCenterY + 3.5}
                      textAnchor="middle"
                      fill="#2B2620"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                      fontSize={10}
                      fontWeight={500}
                    >
                      {el.label}
                    </text>
                  </>
                );
              })()}
            </g>
          )}
        </g>
      );
  };

  const finishMarquee = () => {
    const m = marqueeRef.current;
    if (!m) return;
    marqueeRef.current = null;
    setMarquee(null);
    const w = Math.abs(m.x2 - m.x1);
    const h = Math.abs(m.y2 - m.y1);
    if (w < 4 && h < 4) {
      if (!m.additive) onSelectElement(null);
    } else if (onMarqueeSelect) {
      const ids = marqueeSelectIds(visibleElements, {
        x1: (m.x1 - buildingLeft) / pxPerInch,
        x2: (m.x2 - buildingLeft) / pxPerInch,
        y1: (groundY - m.y1) / pxPerInch,
        y2: (groundY - m.y2) / pxPerInch,
      });
      onMarqueeSelect(ids, m.additive);
    }
  };

  const finishMarqueeRef = useRef(finishMarquee);
  finishMarqueeRef.current = finishMarquee;
  useEffect(() => {
    const up = () => finishMarqueeRef.current();
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
  }, []);

  const viewportContent = (
    <div
      ref={scrollContainerRef}
      style={{ touchAction: 'none', overscrollBehavior: 'contain' }}
      data-zoom-percent={zoomPercent}
      onPointerDownCapture={gesturePointerDown}
      onPointerMoveCapture={gesturePointerMove}
      onPointerUpCapture={(e) => { gesturePointerEnd(e); finishMarquee(); }}
      onPointerCancelCapture={(e) => { gesturePointerEnd(e); marqueeRef.current = null; setMarquee(null); }}
      className={`absolute inset-0 w-full h-full ${effectiveZoom > 1 ? 'overflow-auto' : 'overflow-hidden'}`}
      onScroll={(e) => {
        if (fixedSize) return;
        const target = e.currentTarget;
        setScrollPos({ left: target.scrollLeft, top: target.scrollTop });
      }}
      onPointerMove={(e) => {
        handleViewportPointerMove(e);
        if (marqueeRef.current) {
          const local = toSvgLocal(e.clientX, e.clientY);
          if (local) {
            const next = { ...marqueeRef.current, x2: local.x, y2: local.y };
            marqueeRef.current = next;
            setMarquee(next);
          }
        }
      }}
      onPointerUp={() => finishMarquee()}
      onPointerLeave={handleViewportPointerLeave}
      onPointerDown={(e) => {
        if (
          e.target === e.currentTarget ||
          (e.target as Element).getAttribute('data-zoom-stage') === 'true' ||
          (e.target as Element).getAttribute('data-canvas-bg') === 'true'
        ) {
          gestureRef.current.pan = {
            id: e.pointerId,
            lastX: e.clientX,
            lastY: e.clientY,
            startX: e.clientX,
            startY: e.clientY,
            startTime: performance.now(),
            moved: false,
          };
          if (editingLabelId) commitInlineLabel();
          if (!measureMode && !fixedSize && e.pointerType === 'mouse' && effectiveZoom <= 1.05 && onMarqueeSelect) {
            const local = toSvgLocal(e.clientX, e.clientY);
            if (local) {
              const start = { x1: local.x, y1: local.y, x2: local.x, y2: local.y, additive: e.shiftKey };
              marqueeRef.current = start;
              setMarquee(start);
            }
          } else {
            onSelectElement(null);
          }
        }
      }}
    >
      <div
        data-zoom-stage="true"
        className="flex items-center justify-center"
        style={{ width: stageW, height: stageH }}
      >
        <div
          className="relative shrink-0"
          style={{ width: zoomedW, height: zoomedH }}
        >
          <ArchSvgIdScope prefix={svgIdPrefix}>
          <svg
            ref={svgRef}
            width={size.width}
            height={size.height}
            viewBox={`0 0 ${size.width} ${size.height}`}
            className="block w-full h-full"
            data-finish-mode={activeFinish}
            data-background={background2D}
            data-depth={depthOn ? 'on' : 'off'}
            data-premium={premiumOn ? 'on' : 'off'}
            data-style-2d={activeFinish}
            data-real-sun={activeSun.realSunEnabled ? 'on' : 'off'}
            data-sun-azimuth={realSun ? realSun.azimuthDeg.toFixed(1) : undefined}
            data-sun-altitude={realSun ? realSun.altitudeDeg.toFixed(1) : undefined}
            data-shadow-side={shadowSide}
            role="img"
            aria-label={`2D CAD ${sideLabel}: ${model.buildingCode}, width ${plotWidthLabel}, total height ${totalHeightLabel}`}
            onPointerDown={(e) => {
              if (
                e.target === e.currentTarget ||
                (e.target as Element).getAttribute('data-canvas-bg') === 'true'
              ) {
                if (calloutMode && onAddCallout) {
                  const svgEl = svgRef.current;
                  if (svgEl) {
                    const svgRect = svgEl.getBoundingClientRect();
                    const scaleX = svgRect.width > 0 ? size.width / svgRect.width : 1;
                    const scaleY = svgRect.height > 0 ? size.height / svgRect.height : 1;
                    const txIn = Math.round(((e.clientX - svgRect.left) * scaleX - buildingLeft) / pxPerInch);
                    const tyIn = Math.round((groundY - (e.clientY - svgRect.top) * scaleY) / pxPerInch);
                    const toRight = txIn >= model.plotWidthInches * 0.5;
                    onAddCallout({
                      targetXInches: txIn,
                      targetYInches: tyIn,
                      labelXInches: toRight ? model.plotWidthInches + 34 : -34,
                      labelYInches: tyIn + 14,
                      text: 'Material / Detail Note',
                    });
                  }
                  return;
                }
                if (measureMode && onMeasurePoint) {
                  const svgEl = svgRef.current;
                  if (svgEl) {
                    const svgRect = svgEl.getBoundingClientRect();
                    const scaleX =
                      svgRect.width > 0 ? size.width / svgRect.width : 1;
                    const scaleY =
                      svgRect.height > 0 ? size.height / svgRect.height : 1;
                    const localX = (e.clientX - svgRect.left) * scaleX;
                    const localY = (e.clientY - svgRect.top) * scaleY;
                    onMeasurePoint({
                      x: Math.round((localX - buildingLeft) / pxPerInch),
                      y: Math.round((groundY - localY) / pxPerInch),
                    });
                  }
                  return;
                }
                if (editingLabelId) commitInlineLabel();
                if (!onMarqueeSelect || fixedSize) onSelectElement(null);
              }
            }}
          >
            {/* Depth switch flattening (v17.72) — inside the SVG so
                PNG/PDF/SVG exports respect Depth Off. */}
            <style>{DEPTH_FLAT_CSS}</style>
            <defs>
              {hasCut && (
                <clipPath id={cutClipId} clipPathUnits="userSpaceOnUse">
                  <path d={cutClipPathD} clipRule="evenodd" />
                </clipPath>
              )}
              {/* Centralized Procedural Architectural Materials, AO, Pencil Hatch & Paper Grain */}
              <ArchMaterialDefs
                pxPerInch={pxPerInch}
                originX={buildingLeft}
                originY={groundY}
                mode={activeFinish}
              />
              {/* Render polish (v17.13): soft cast shadow, warm daylight
                  wash, glass sheen — gradient-only, no SVG filters (fast). */}
              <pattern id={uid('arch-concrete-stipple')} width="16" height="16" patternUnits="userSpaceOnUse">
                <circle cx="3" cy="4" r="0.6" fill="#475569" fillOpacity="0.42" /><circle cx="11" cy="2.5" r="0.48" fill="#475569" fillOpacity="0.34" />
                <circle cx="7.5" cy="10.5" r="0.65" fill="#475569" fillOpacity="0.38" /><circle cx="14" cy="13" r="0.52" fill="#475569" fillOpacity="0.34" />
                <path d="M 1.2 13.2 L 2.4 12.1 L 2.8 13.5 Z" fill="#475569" fillOpacity="0.28" />
              </pattern>
              {/* Sheen strokes: empty pattern in Clay so no sheen renders there. */}
              <pattern id={uid('arch-glass-sheen-strokes')} width="44" height="44" patternUnits="userSpaceOnUse">
                {!isClayMode && (
                  <>
                    <line x1="8" y1="22" x2="22" y2="8" stroke="#334155" strokeWidth="0.75" strokeOpacity="0.42" />
                    <line x1="12" y1="24" x2="20" y2="16" stroke="#334155" strokeWidth="0.6" strokeOpacity="0.32" />
                    <line x1="26" y1="36" x2="36" y2="26" stroke="#334155" strokeWidth="0.7" strokeOpacity="0.38" />
                  </>
                )}
              </pattern>
              <pattern id={uid('arch-wood-slats')} width="4.5" height="20" patternUnits="userSpaceOnUse">
                <rect width="4.5" height="20" fill="#D6C4AE" />
                <line x1="0.4" y1="0" x2="0.4" y2="20" stroke="#4A3A2B" strokeWidth="0.68" />
                <line x1="2.3" y1="0" x2="2.3" y2="20" stroke="#7A624B" strokeWidth="0.35" strokeOpacity="0.45" />
              </pattern>
              <linearGradient id={uid('arch-soft-cast')} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2A2118" stopOpacity="0.34" />
                <stop offset="55%" stopColor="#2A2118" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#2A2118" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={uid('arch-warm-daylight')} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFF3DC" stopOpacity="0.20" />
                <stop offset="45%" stopColor="#FFF3DC" stopOpacity="0.05" />
                <stop offset="100%" stopColor="#3A2E20" stopOpacity="0.10" />
              </linearGradient>
              <linearGradient id={uid('arch-glass-sheen')} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
                <stop offset="38%" stopColor="#FFFFFF" stopOpacity="0.06" />
                <stop offset="62%" stopColor="#FFFFFF" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>

              {/* Stage 8 Material Library: SAME texture canvas as the 3D
                  albedo map, tiled at true scale — pattern width/height
                  are tile FEET x pxPerFoot, anchored at the building
                  origin so joints stay put at any zoom. */}
              {!isClayMode &&
                model.floors.map((floor) => {
                  const assignment = floorMaterials?.[floor.index];
                  const libMat = getLibraryMaterial(assignment?.materialId);
                  if (!assignment || !libMat) return null;
                  const tile = effectiveTileFt(libMat, assignment);
                  const tileWPx = tile.widthFt * pxPerFoot;
                  const tileHPx = tile.heightFt * pxPerFoot;
                  return (
                    <pattern
                      key={`lib-mat-${floor.index}`}
                      id={uid(`lib-mat-${floor.index}`)}
                      x={buildingLeft}
                      y={groundY}
                      width={tileWPx}
                      height={tileHPx}
                      patternUnits="userSpaceOnUse"
                      patternTransform={
                        assignment.rotationDeg
                          ? `rotate(${assignment.rotationDeg} ${buildingLeft} ${groundY})`
                          : undefined
                      }
                    >
                      <image
                        href={getMaterialDataUrl(libMat.id)}
                        x={0}
                        y={0}
                        width={tileWPx}
                        height={tileHPx}
                        preserveAspectRatio="none"
                      />
                    </pattern>
                  );
                })}

              {/* Fine 45-degree architectural concrete hatch for 6" RCC slab bands */}
              <pattern
                id={uid('cad-slab-hatch')}
                width="6"
                height="6"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <rect
                  width="6"
                  height="6"
                  fill={isClayMode ? '#ECEEF2' : '#EFE7D8'}
                />
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="6"
                  stroke={isClayMode ? '#C2C6CE' : '#B3A48D'}
                  strokeWidth="0.85"
                />
              </pattern>

              {/* Subtle plinth masonry band fill */}
              <pattern
                id={uid('cad-plinth-hatch')}
                width="8"
                height="8"
                patternUnits="userSpaceOnUse"
              >
                <rect
                  width="8"
                  height="8"
                  fill={isClayMode ? '#F4F5F7' : '#F3EDE1'}
                />
                <line
                  x1="0"
                  y1="4"
                  x2="8"
                  y2="4"
                  stroke={isClayMode ? '#D5D9E0' : '#DCD4C4'}
                  strokeWidth="0.65"
                />
              </pattern>

              {/* Soft sky gradient visible through perforated parapet cutouts */}
              <linearGradient
                id={uid('cad-parapet-sky')}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor={isClayMode ? '#ECEEF1' : '#E8E4DA'}
                />
                <stop
                  offset="100%"
                  stopColor={isClayMode ? '#FFFFFF' : '#F7F3EA'}
                />
              </linearGradient>

              {/* Architectural earth section hatch underneath the ground line */}
              <pattern
                id={uid('cad-earth-hatch')}
                width="10"
                height="10"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(-45)"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="10"
                  stroke={isClayMode ? '#D4D8DF' : '#D9CEBB'}
                  strokeWidth="0.9"
                />
                <line
                  x1="3.5"
                  y1="0"
                  x2="3.5"
                  y2="10"
                  stroke={isClayMode ? '#D4D8DF' : '#D9CEBB'}
                  strokeWidth="0.9"
                />
              </pattern>

              {/* Flat 2D CAD wall finish overlay patterns (light-wall & dark-wall ink variants) */}
              {(['light', 'dark'] as const).map((tone) => {
                const isDark = tone === 'dark';
                const ink = isDark
                  ? 'rgba(255, 255, 255, 0.28)'
                  : 'rgba(15, 23, 42, 0.22)';
                const inkFine = isDark
                  ? 'rgba(255, 255, 255, 0.16)'
                  : 'rgba(15, 23, 42, 0.13)';
                const tint = isDark
                  ? 'rgba(255, 255, 255, 0.06)'
                  : 'rgba(15, 23, 42, 0.045)';

                const stoneW = Math.max(26, Math.min(48, 24 * pxPerInch));
                const stoneH = Math.max(13, Math.min(24, 12 * pxPerInch));
                const plankH = Math.max(6, Math.min(11, 5.5 * pxPerInch));
                const plankW = plankH * 8;
                const flutePitch = Math.max(5, Math.min(9.5, 4.2 * pxPerInch));
                const brickW = Math.max(12, Math.min(22, 9 * pxPerInch));
                const brickH = Math.max(4.8, Math.min(8.5, 3.2 * pxPerInch));

                return (
                  <Fragment key={`wall-finish-defs-${tone}`}>
                    <pattern
                      id={uid(`cad-finish-stone-${tone}`)}
                      x={buildingLeft}
                      y={groundY}
                      width={stoneW}
                      height={stoneH * 2}
                      patternUnits="userSpaceOnUse"
                    >
                      <rect
                        x={0}
                        y={0}
                        width={stoneW}
                        height={stoneH}
                        fill={tint}
                      />
                      <rect
                        x={stoneW * 0.5}
                        y={stoneH}
                        width={stoneW * 0.5}
                        height={stoneH}
                        fill={tint}
                      />
                      <line
                        x1={0}
                        y1={0.5}
                        x2={stoneW}
                        y2={0.5}
                        stroke={ink}
                        strokeWidth="0.95"
                      />
                      <line
                        x1={0}
                        y1={stoneH}
                        x2={stoneW}
                        y2={stoneH}
                        stroke={ink}
                        strokeWidth="0.95"
                      />
                      <line
                        x1={0.5}
                        y1={0}
                        x2={0.5}
                        y2={stoneH}
                        stroke={ink}
                        strokeWidth="0.95"
                      />
                      <line
                        x1={stoneW * 0.5}
                        y1={stoneH}
                        x2={stoneW * 0.5}
                        y2={stoneH * 2}
                        stroke={ink}
                        strokeWidth="0.95"
                      />
                    </pattern>

                    <pattern
                      id={uid(`cad-finish-wooden-look-${tone}`)}
                      x={buildingLeft}
                      y={groundY}
                      width={plankW}
                      height={plankH * 4}
                      patternUnits="userSpaceOnUse"
                    >
                      <rect
                        x={0}
                        y={plankH}
                        width={plankW}
                        height={plankH}
                        fill={tint}
                      />
                      <rect
                        x={0}
                        y={plankH * 3}
                        width={plankW}
                        height={plankH}
                        fill={tint}
                      />
                      {[0, 1, 2, 3].map((row) => (
                        <line
                          key={`wp-h-${row}`}
                          x1={0}
                          y1={row * plankH + 0.4}
                          x2={plankW}
                          y2={row * plankH + 0.4}
                          stroke={ink}
                          strokeWidth="0.85"
                        />
                      ))}
                      <line
                        x1={plankW * 0.22}
                        y1={0}
                        x2={plankW * 0.22}
                        y2={plankH}
                        stroke={ink}
                        strokeWidth="0.8"
                      />
                      <line
                        x1={plankW * 0.68}
                        y1={plankH}
                        x2={plankW * 0.68}
                        y2={plankH * 2}
                        stroke={ink}
                        strokeWidth="0.8"
                      />
                      <line
                        x1={plankW * 0.42}
                        y1={plankH * 2}
                        x2={plankW * 0.42}
                        y2={plankH * 3}
                        stroke={ink}
                        strokeWidth="0.8"
                      />
                      <line
                        x1={plankW * 0.84}
                        y1={plankH * 3}
                        x2={plankW * 0.84}
                        y2={plankH * 4}
                        stroke={ink}
                        strokeWidth="0.8"
                      />
                    </pattern>

                    <pattern
                      id={uid(`cad-finish-textured-paint-${tone}`)}
                      x={buildingLeft}
                      y={groundY}
                      width={22}
                      height={22}
                      patternUnits="userSpaceOnUse"
                    >
                      <circle cx={3} cy={4} r={0.85} fill={ink} />
                      <circle cx={11} cy={2.5} r={0.65} fill={inkFine} />
                      <circle cx={18.5} cy={5.5} r={0.8} fill={ink} />
                      <circle cx={7.5} cy={9.5} r={0.9} fill={ink} />
                      <circle cx={15} cy={10} r={0.7} fill={inkFine} />
                      <circle cx={2.5} cy={14.5} r={0.7} fill={inkFine} />
                      <circle cx={11.5} cy={15.5} r={0.85} fill={ink} />
                      <circle cx={19.5} cy={14} r={0.75} fill={inkFine} />
                      <circle cx={6} cy={19.5} r={0.75} fill={inkFine} />
                      <circle cx={16} cy={19} r={0.85} fill={ink} />
                    </pattern>

                    <pattern
                      id={uid(`cad-finish-fluted-${tone}`)}
                      x={buildingLeft}
                      y={groundY}
                      width={flutePitch}
                      height={16}
                      patternUnits="userSpaceOnUse"
                    >
                      <rect
                        x={0}
                        y={0}
                        width={flutePitch * 0.44}
                        height={16}
                        fill={tint}
                      />
                      <line
                        x1={0.5}
                        y1={0}
                        x2={0.5}
                        y2={16}
                        stroke={ink}
                        strokeWidth="0.95"
                      />
                      <line
                        x1={flutePitch * 0.46}
                        y1={0}
                        x2={flutePitch * 0.46}
                        y2={16}
                        stroke={inkFine}
                        strokeWidth="0.7"
                      />
                    </pattern>

                    <pattern
                      id={uid(`cad-finish-brick-${tone}`)}
                      x={buildingLeft}
                      y={groundY}
                      width={brickW}
                      height={brickH * 2}
                      patternUnits="userSpaceOnUse"
                    >
                      <rect
                        x={0}
                        y={brickH}
                        width={brickW * 0.5}
                        height={brickH}
                        fill={tint}
                      />
                      <line
                        x1={0}
                        y1={0.4}
                        x2={brickW}
                        y2={0.4}
                        stroke={ink}
                        strokeWidth="0.8"
                      />
                      <line
                        x1={0}
                        y1={brickH}
                        x2={brickW}
                        y2={brickH}
                        stroke={ink}
                        strokeWidth="0.8"
                      />
                      <line
                        x1={0.4}
                        y1={0}
                        x2={0.4}
                        y2={brickH}
                        stroke={ink}
                        strokeWidth="0.8"
                      />
                      <line
                        x1={brickW * 0.5}
                        y1={brickH}
                        x2={brickW * 0.5}
                        y2={brickH * 2}
                        stroke={ink}
                        strokeWidth="0.8"
                      />
                    </pattern>

                    <pattern
                      id={uid(`cad-finish-exposed-brick-${tone}`)}
                      x={buildingLeft}
                      y={groundY}
                      width={brickW * 2}
                      height={brickH * 2}
                      patternUnits="userSpaceOnUse"
                    >
                      <rect
                        x={0}
                        y={0}
                        width={brickW}
                        height={brickH}
                        fill={tint}
                      />
                      <rect
                        x={brickW * 0.5}
                        y={brickH}
                        width={brickW}
                        height={brickH}
                        fill={
                          isDark
                            ? 'rgba(0,0,0,0.16)'
                            : 'rgba(15,23,42,0.08)'
                        }
                      />
                      <line
                        x1={0}
                        y1={0.6}
                        x2={brickW * 2}
                        y2={0.6}
                        stroke="rgba(255,255,255,0.48)"
                        strokeWidth="1.2"
                      />
                      <line
                        x1={0}
                        y1={brickH}
                        x2={brickW * 2}
                        y2={brickH}
                        stroke="rgba(255,255,255,0.48)"
                        strokeWidth="1.2"
                      />
                      <line
                        x1={0.6}
                        y1={0}
                        x2={0.6}
                        y2={brickH}
                        stroke="rgba(255,255,255,0.44)"
                        strokeWidth="1.05"
                      />
                      <line
                        x1={brickW}
                        y1={0}
                        x2={brickW}
                        y2={brickH}
                        stroke="rgba(255,255,255,0.44)"
                        strokeWidth="1.05"
                      />
                      <line
                        x1={brickW * 0.5}
                        y1={brickH}
                        x2={brickW * 0.5}
                        y2={brickH * 2}
                        stroke="rgba(255,255,255,0.44)"
                        strokeWidth="1.05"
                      />
                      <line
                        x1={brickW * 1.5}
                        y1={brickH}
                        x2={brickW * 1.5}
                        y2={brickH * 2}
                        stroke="rgba(255,255,255,0.44)"
                        strokeWidth="1.05"
                      />
                    </pattern>

                    <pattern
                      id={uid(`cad-finish-travertine-${tone}`)}
                      x={buildingLeft}
                      y={groundY}
                      width={stoneW * 1.15}
                      height={stoneH * 2}
                      patternUnits="userSpaceOnUse"
                    >
                      <line
                        x1={0}
                        y1={stoneH}
                        x2={stoneW * 1.15}
                        y2={stoneH}
                        stroke={inkFine}
                        strokeWidth="0.75"
                      />
                      <line
                        x1={stoneW * 0.55}
                        y1={0}
                        x2={stoneW * 0.55}
                        y2={stoneH}
                        stroke={inkFine}
                        strokeWidth="0.7"
                      />
                      <line
                        x1={stoneW * 0.08}
                        y1={stoneH * 0.34}
                        x2={stoneW * 0.48}
                        y2={stoneH * 0.34}
                        stroke={ink}
                        strokeWidth="0.95"
                        strokeLinecap="round"
                      />
                      <line
                        x1={stoneW * 0.24}
                        y1={stoneH * 1.38}
                        x2={stoneW * 0.78}
                        y2={stoneH * 1.38}
                        stroke={ink}
                        strokeWidth="0.95"
                        strokeLinecap="round"
                      />
                    </pattern>

                    <pattern
                      id={uid(`cad-finish-marble-${tone}`)}
                      x={buildingLeft}
                      y={groundY}
                      width={44}
                      height={44}
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d="M-2,34 Q10,26 22,19 T46,6"
                        fill="none"
                        stroke={ink}
                        strokeWidth="0.95"
                      />
                      <path
                        d="M6,44 Q19,35 30,29 T46,20"
                        fill="none"
                        stroke={inkFine}
                        strokeWidth="0.75"
                      />
                    </pattern>

                    <pattern
                      id={uid(`cad-finish-granite-${tone}`)}
                      x={buildingLeft}
                      y={groundY}
                      width={26}
                      height={26}
                      patternUnits="userSpaceOnUse"
                    >
                      <circle cx={4} cy={4.5} r={0.85} fill={ink} />
                      <circle cx={11} cy={3} r={0.65} fill={inkFine} />
                      <circle cx={19.5} cy={5.5} r={0.9} fill={ink} />
                      <circle cx={7.5} cy={12} r={0.75} fill={ink} />
                      <circle cx={13} cy={17.5} r={0.9} fill={ink} />
                      <circle cx={21} cy={19.5} r={0.8} fill={ink} />
                    </pattern>

                    <pattern
                      id={uid(`cad-finish-hpl-wood-${tone}`)}
                      x={buildingLeft}
                      y={groundY}
                      width={stoneW * 0.9}
                      height={stoneH * 2.4}
                      patternUnits="userSpaceOnUse"
                    >
                      <rect
                        x={0}
                        y={0}
                        width={stoneW * 0.45}
                        height={stoneH * 2.4}
                        fill={tint}
                      />
                      <line
                        x1={0.6}
                        y1={0}
                        x2={0.6}
                        y2={stoneH * 2.4}
                        stroke="rgba(15,23,42,0.34)"
                        strokeWidth="1.2"
                      />
                      <line
                        x1={stoneW * 0.45}
                        y1={0}
                        x2={stoneW * 0.45}
                        y2={stoneH * 2.4}
                        stroke="rgba(15,23,42,0.34)"
                        strokeWidth="1.2"
                      />
                    </pattern>

                    <pattern
                      id={uid(`cad-finish-slate-${tone}`)}
                      x={buildingLeft}
                      y={groundY}
                      width={stoneW}
                      height={16}
                      patternUnits="userSpaceOnUse"
                    >
                      <rect
                        x={0}
                        y={0}
                        width={stoneW * 0.58}
                        height={4}
                        fill={tint}
                      />
                      <rect
                        x={stoneW * 0.36}
                        y={8}
                        width={stoneW * 0.64}
                        height={4}
                        fill={tint}
                      />
                      {[0, 4, 8, 12].map((yPos) => (
                        <line
                          key={`sl-${yPos}`}
                          x1={0}
                          y1={yPos + 0.4}
                          x2={stoneW}
                          y2={yPos + 0.4}
                          stroke={ink}
                          strokeWidth="0.85"
                        />
                      ))}
                    </pattern>

                    <pattern
                      id={uid(`cad-finish-sandstone-${tone}`)}
                      x={buildingLeft}
                      y={groundY}
                      width={stoneW}
                      height={stoneH * 2}
                      patternUnits="userSpaceOnUse"
                    >
                      <rect
                        x={0}
                        y={stoneH}
                        width={stoneW * 0.5}
                        height={stoneH}
                        fill={tint}
                      />
                      <line
                        x1={0}
                        y1={0.5}
                        x2={stoneW}
                        y2={0.5}
                        stroke={ink}
                        strokeWidth="0.9"
                      />
                      <line
                        x1={0}
                        y1={stoneH}
                        x2={stoneW}
                        y2={stoneH}
                        stroke={ink}
                        strokeWidth="0.9"
                      />
                    </pattern>

                    <pattern
                      id={uid(`cad-finish-kota-stone-${tone}`)}
                      x={buildingLeft}
                      y={groundY}
                      width={stoneW * 0.9}
                      height={stoneW * 0.65}
                      patternUnits="userSpaceOnUse"
                    >
                      <rect
                        x={0}
                        y={0}
                        width={stoneW * 0.45}
                        height={stoneW * 0.325}
                        fill={tint}
                      />
                      <rect
                        x={stoneW * 0.45}
                        y={stoneW * 0.325}
                        width={stoneW * 0.45}
                        height={stoneW * 0.325}
                        fill={tint}
                      />
                      <line
                        x1={0}
                        y1={0.5}
                        x2={stoneW * 0.9}
                        y2={0.5}
                        stroke={ink}
                        strokeWidth="0.85"
                      />
                      <line
                        x1={0}
                        y1={stoneW * 0.325}
                        x2={stoneW * 0.9}
                        y2={stoneW * 0.325}
                        stroke={ink}
                        strokeWidth="0.85"
                      />
                    </pattern>

                    <pattern
                      id={uid(`cad-finish-cement-${tone}`)}
                      x={buildingLeft}
                      y={groundY}
                      width={stoneW * 1.1}
                      height={stoneH * 2}
                      patternUnits="userSpaceOnUse"
                    >
                      <line
                        x1={0}
                        y1={0.5}
                        x2={stoneW * 1.1}
                        y2={0.5}
                        stroke={ink}
                        strokeWidth="0.8"
                      />
                      <line
                        x1={0}
                        y1={stoneH}
                        x2={stoneW * 1.1}
                        y2={stoneH}
                        stroke={ink}
                        strokeWidth="0.8"
                      />
                      <circle cx={5} cy={5} r={1.05} fill={ink} />
                      <circle cx={stoneW * 0.55 - 5} cy={5} r={1.05} fill={ink} />
                    </pattern>

                    <pattern
                      id={uid(`cad-finish-glass-${tone}`)}
                      x={buildingLeft}
                      y={groundY}
                      width={36}
                      height={36}
                      patternUnits="userSpaceOnUse"
                    >
                      <polygon
                        points="2,0 11,0 0,24 -4,24"
                        fill="rgba(255,255,255,0.22)"
                      />
                      <polygon
                        points="26,0 32,0 16,36 10,36"
                        fill="rgba(255,255,255,0.16)"
                      />
                    </pattern>
                  </Fragment>
                );
              })}

              {/* Subtle diagonal amber hatch for canvas-only Compound Zone drafting strip */}
              <pattern
                id={uid('cad-compound-zone-hatch')}
                width="8"
                height="8"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="8"
                  stroke="rgba(217, 119, 6, 0.16)"
                  strokeWidth="1.2"
                />
              </pattern>
            </defs>

            {/* Archival cotton paper (Hand-Rendered) or crisp white studio backdrop (SketchUp Clay) */}
            {/* Reel export (v17.73) replaces this landscape backdrop with a
                full 9:16 portrait backdrop; editor/PNG/PDF unchanged. */}
            <g data-reel-backdrop="paper">
            <ArchPaperBackdrop
              width={size.width}
              height={size.height}
              mode={activeFinish}
              lightingMode={activeSun.lightingMode}
            />
            </g>
            {/* Gemini environment: photoreal palms/treeline, watercolor
                trees+wash, warm-marker drafting ticks (behind building) */}
            <ArchEnvironmentBackdrop
              width={size.width}
              height={size.height}
              buildingLeft={buildingLeft}
              buildingRight={buildingRight}
              buildingW={buildingW}
              parapetTopY={parapetTopY}
              groundY={groundY}
              pxPerInch={pxPerInch}
              floorYs={model.floors.map((f) => yAt(f.floorLevelInches))}
              mode={activeFinish}
              lightingMode={activeSun.lightingMode}
              showScene={effectiveShowScene}
            />
            {/* Chosen 2D Background (v17.71) — inside the SVG so PNG/PDF
                exports include it; 'default' renders nothing extra. */}
            <Background2DBackdrop background={background2D} width={size.width} height={size.height} />

            {/* Subtle architectural coordinate grid (suppressed in SketchUp Clay & Presentation Callout mode) */}
            {background2D === 'default' && !isClayMode && activeFinish !== 'photoreal-daylight' && activeSun.lightingMode !== 'dusk' && !showCallouts && !(fixedSize && isCleanFinish) && (
              <g aria-hidden="true" pointerEvents="none" data-reel-backdrop="grid">
                {verticalGridLines.map((x, idx) => (
                  <line
                    key={`vg-${idx}`}
                    x1={x}
                    y1={10}
                    x2={x}
                    y2={size.height - 32}
                    stroke="#EFE8DB"
                    strokeOpacity={0.65}
                    strokeWidth="0.7"
                  />
                ))}
                {horizontalGridLines.map((y, idx) => (
                  <line
                    key={`hg-${idx}`}
                    x1={10}
                    y1={y}
                    x2={size.width - 10}
                    y2={y}
                    stroke="#EFE8DB"
                    strokeOpacity={0.65}
                    strokeWidth="0.7"
                  />
                ))}
              </g>
            )}

            {/* ================================================================
                BUILDING ELEVATION GEOMETRY (Plinth, Floor Bands, Slabs, Parapet)
                ================================================================ */}
            <g
              opacity={hideWall ? 0 : 1}
              style={hideWall ? { pointerEvents: 'none' } : undefined}
              data-reel-content="building"
              clipPath={cutClip}
            >
              <g>
                {/* Grounded architectural massing contact shadow & right-edge shadow return */}
                <rect
                  x={buildingLeft - 6 + (realSun ? realSun.dxFactor * 14 : 8)}
                  y={groundY}
                  width={buildingW + 16}
                  height={5}
                  fill={archSvgUrl(uid, 'arch-ao-top')}
                  fillOpacity={0.5}
                  pointerEvents="none"
                />
                <rect
                  x={
                    shadowSide === 'left'
                      ? buildingLeft
                      : buildingRight - Math.min(12, buildingW * 0.038)
                  }
                  y={parapetTopY}
                  width={Math.min(12, buildingW * 0.038)}
                  height={groundY - parapetTopY}
                  fill={shadowSide === 'left' ? archSvgUrl(uid, 'arch-ao-left') : archSvgUrl(uid, 'arch-ao-right')}
                  fillOpacity={isClayMode ? 0.35 : 0.42}
                  pointerEvents="none"
                />

                {/* Plinth band (0" to 1'-6" above ground) */}
                <rect
                  x={buildingLeft}
                  y={plinthTopY}
                  width={buildingW}
                  height={plinthPx}
                  fill={archSvgUrl(uid, 'cad-plinth-hatch')}
                  stroke={finishTokens.inkProfile}
                  strokeWidth={finishTokens.swProfile}
                  data-canvas-bg="true"
                />
                {plinthPx >= 15 &&
                  buildingW >= 68 &&
                  visibleElements.length === 0 && (
                    <text
                      x={buildingLeft + buildingW / 2}
                      y={plinthTopY + plinthPx / 2 + 3.5}
                      textAnchor="middle"
                      fill="#857763"
                      fontSize={Math.min(10, labelFontSize)}
                      fontFamily="Plus Jakarta Sans, sans-serif"
                      fontWeight={500}
                      pointerEvents="none"
                    >
                      Plinth
                    </text>
                  )}

                {/* Floor bands (Ground Floor through Top Upper Floor) + 6" RCC Slabs */}
                {model.floors.map((floor) => {
                  const floorBottomY = yAt(floor.floorLevelInches);
                  const ceilingY = yAt(floor.ceilingLevelInches);
                  const slabTopY = yAt(floor.slabTopInches);
                  const clearH = floorBottomY - ceilingY;
                  const slabH = ceilingY - slabTopY;
                  const rawWallFill =
                    floorColors[floor.index] ?? DEFAULT_WALL_COLOR;
                  const wallFill = isClayMode
                    ? floor.index === 0
                      ? '#ECEEF2'
                      : '#F8F9FA'
                    : rawWallFill;
                  const wallIsDark = !isClayMode && isDarkHex(wallFill);
                  const wallFinish =
                    floorFinishes[floor.index] ?? DEFAULT_WALL_FINISH;
                  const fLeft = buildingLeft + floor.leftInches * pxPerInch;
                  const fW = floor.widthInches * pxPerInch;
                  const fRight = fLeft + fW;
                  const isStilt = floor.role === 'stilt';
                  const isSetback = floor.frontSetbackInches > 0;
                  const strokeW = isSetback ? getDepthPlaneStyle('setback').strokeWidth : finishTokens.swProfile;

                  return (
                    <g key={floor.code}>
                      <rect
                        x={fLeft}
                        y={ceilingY}
                        width={fW}
                        height={clearH}
                        fill={wallFill}
                        data-canvas-bg="true"
                        onPointerDown={() => onSelectFloor(floor.index)}
                      />

                      {/* Stage 8 library material (same texture as 3D) */}
                      {!isClayMode &&
                        floorMaterials?.[floor.index] &&
                        getLibraryMaterial(
                          floorMaterials[floor.index].materialId
                        ) && (
                          <>
                            <rect
                              x={fLeft}
                              y={ceilingY}
                              width={fW}
                              height={clearH}
                              fill={archSvgUrl(uid, `lib-mat-${floor.index}`)}
                              data-material-id={
                                floorMaterials[floor.index].materialId
                              }
                              data-material-floor={floor.index}
                              pointerEvents="none"
                            />
                            {floorMaterials[floor.index].tintHex && (
                              <rect
                                x={fLeft}
                                y={ceilingY}
                                width={fW}
                                height={clearH}
                                fill={floorMaterials[floor.index].tintHex}
                                fillOpacity={0.28}
                                style={{ mixBlendMode: 'multiply' }}
                                pointerEvents="none"
                              />
                            )}
                          </>
                        )}

                      {/* Wall finish pattern (upgraded procedural stone/teak/concrete in hand-rendered mode) */}
                      {!isClayMode &&
                        !floorMaterials?.[floor.index] &&
                        wallFinish !== 'smooth' && (
                        <rect
                          x={fLeft}
                          y={ceilingY}
                          width={fW}
                          height={clearH}
                          fill={
                            wallFinish === 'slate'
                              ? archSvgUrl(uid, 'arch-mat-slate-stone')
                              : wallFinish === 'stone' ||
                                  wallFinish === 'sandstone' ||
                                  wallFinish === 'travertine'
                                ? archSvgUrl(uid, 'arch-mat-stone-veneer')
                              : wallFinish === 'wooden-look' ||
                                  wallFinish === 'hpl-wood'
                                ? archSvgUrl(uid, 'arch-mat-teak-cladding')
                                : wallFinish === 'cement' || wallFinish === 'kota-stone'
                                  ? activeFinish === 'architectural-ink'
                                    ? archSvgUrl(uid, 'arch-mat-concrete-stipple')
                                    : archSvgUrl(uid, 'arch-mat-concrete')
                                  : wallFinish === 'textured-paint'
                                    ? activeFinish === 'architectural-ink'
                                      ? archSvgUrl(uid, 'arch-mat-concrete-stipple')
                                      : archSvgUrl(uid, 'arch-mat-stucco')
                                  : archSvgUrl(uid, `cad-finish-${wallFinish}-${wallIsDark ? 'dark' : 'light'}`)
                          }
                          pointerEvents="none"
                        />
                      )}

                      {/* Baked stucco wash on smooth walls (Photoreal / Watercolor / Marker) */}
                      {!isClayMode && !floorMaterials?.[floor.index] && wallFinish === 'smooth' && activeFinish !== 'hand-rendered' && activeFinish !== 'architectural-ink' && (
                        <rect
                          x={fLeft}
                          y={ceilingY}
                          width={fW}
                          height={clearH}
                          fill={archSvgUrl(uid, 'arch-mat-stucco')}
                          fillOpacity={activeFinish === 'photoreal-daylight' ? 0.55 : activeFinish === 'warm-marker' ? 0.35 : 0.3}
                          pointerEvents="none"
                        />
                      )}

                      {/* Top-left directional sunlight wash, deep soffit AO & slab cast shadow */}
                      <rect
                        x={shadowSide === 'left' ? fRight - fW * 0.16 : fLeft}
                        y={ceilingY}
                        width={fW * 0.16}
                        height={clearH}
                        fill="#FFFFFF"
                        fillOpacity={isClayMode ? 0.25 : 0.12}
                        pointerEvents="none"
                      />
                      <rect
                        x={shadowSide === 'left' ? fLeft : fRight - fW * 0.12}
                        y={ceilingY}
                        width={fW * 0.12}
                        height={clearH}
                        fill={shadowSide === 'left' ? archSvgUrl(uid, 'arch-ao-left') : archSvgUrl(uid, 'arch-ao-right')}
                        fillOpacity={isClayMode ? 0.32 : 0.36}
                        pointerEvents="none"
                      />
                      <rect
                        x={fLeft}
                        y={ceilingY}
                        width={fW}
                        height={Math.min(18, clearH * 0.14)}
                        fill={archSvgUrl(uid, 'arch-ao-top')}
                        fillOpacity={isClayMode ? 0.56 : 0.44}
                        pointerEvents="none"
                      />
                      {finishTokens.usePencilHatch && (
                        <rect
                          x={fLeft}
                          y={ceilingY}
                          width={fW}
                          height={Math.min(11, clearH * 0.085)}
                          fill={archSvgUrl(uid, 'arch-pencil-hatch')}
                          pointerEvents="none"
                        />
                      )}

                      {floor.frontSetbackInches > 0 && (
                        <rect x={fLeft} y={ceilingY} width={fW} height={clearH} fill="#E8EDF2" fillOpacity={activeFinish === 'architectural-ink' ? 0.22 : 0.14} pointerEvents="none" />
                      )}
                      {finishTokens.useArchitecturalHatches && (wallFinish === 'cement' || wallFinish === 'textured-paint') && (
                        <rect x={fLeft} y={ceilingY} width={fW} height={clearH} fill={archSvgUrl(uid, 'arch-concrete-stipple')} pointerEvents="none" />
                      )}
                      {!isClayMode && activeFinish !== 'architectural-ink' && (
                        <>
                          <rect x={fLeft} y={ceilingY} width={fW} height={clearH}
                            fill={archSvgUrl(uid, 'arch-warm-daylight')} pointerEvents="none"
                            opacity={activeFinish === 'hand-rendered' || activeFinish === 'warm-marker' ? 0.5 : 1}
                            style={{ mixBlendMode: 'multiply' }} />
                          <rect x={fLeft} y={floorBottomY - Math.min(16, clearH * 0.12)}
                            width={fW} height={Math.min(16, clearH * 0.12)}
                            fill={archSvgUrl(uid, 'arch-ao-bottom')} fillOpacity={0.30} pointerEvents="none"
                            style={{ mixBlendMode: 'multiply' }} />
                        </>
                      )}
                      {/* Thin warm-black architectural perimeter edges */}
                      <line
                        x1={fLeft}
                        y1={ceilingY}
                        x2={fLeft}
                        y2={floorBottomY}
                        stroke={finishTokens.inkProfile}
                        strokeWidth={strokeW}
                        pointerEvents="none"
                      />
                      <line
                        x1={fRight}
                        y1={ceilingY}
                        x2={fRight}
                        y2={floorBottomY}
                        stroke={finishTokens.inkProfile}
                        strokeWidth={strokeW}
                        pointerEvents="none"
                      />
                      <line
                        x1={fLeft}
                        y1={floorBottomY}
                        x2={fRight}
                        y2={floorBottomY}
                        stroke={finishTokens.inkDetail}
                        strokeWidth={
                          floor.index === 0
                            ? strokeW
                            : finishTokens.swHairline
                        }
                        pointerEvents="none"
                      />


                      {isStilt && (
                        <g pointerEvents="none">
                          <rect x={fLeft} y={ceilingY} width={fW} height={clearH} fill="#2B2722" fillOpacity={isClayMode ? 0.08 : 0.22} />
                          {Array.from({length: Math.max(2, Math.round(floor.widthInches / 120) + 1)}).map((_, ci, arr) => {
                            const cx = fLeft + (ci * fW) / Math.max(1, arr.length - 1);
                            const cw = Math.max(5, 9 * pxPerInch);
                            return <rect key={ci} x={Math.min(fRight - cw, Math.max(fLeft, cx - cw / 2))} y={ceilingY} width={cw} height={clearH} fill={isClayMode ? '#D8DCE2' : '#E8E2D6'} stroke={finishTokens.inkDetail} strokeWidth={finishTokens.swHairline} />;
                          })}
                          <text x={fLeft + fW / 2} y={ceilingY + 14} textAnchor="middle" fontSize={9} fill="#6B6257" fontFamily="Plus Jakarta Sans, sans-serif" fontWeight={600}>STILT PARKING</text>
                        </g>
                      )}
                      {(floor.leftInches > 0 || floor.rightInches < model.plotWidthInches) && (
                        <rect x={buildingLeft} y={floorBottomY - Math.max(2, 3 * pxPerInch)} width={buildingW} height={Math.max(2, 3 * pxPerInch)} fill="#D8D0C2" fillOpacity={0.85} pointerEvents="none" />
                      )}
                      {/* Structural Slab Band (variable thickness) */}
                      <rect
                        x={fLeft}
                        y={slabTopY}
                        width={fW}
                        height={Math.max(1.5, slabH)}
                        fill={isClayMode ? '#FFFFFF' : archSvgUrl(uid, 'cad-slab-hatch')}
                        stroke={finishTokens.inkDetail}
                        strokeWidth={finishTokens.swDetail}
                        data-canvas-bg="true"
                      />
                    </g>
                  );
                })}

                {/* Parapet wall (editable 0-96in, anchored to top floor envelope) */}
                {model.parapetHeightInches > 0 && (
                <g transform={`translate(${buildingLeft + model.topFloorLeftInches * pxPerInch} 0) scale(${model.topFloorWidthInches / Math.max(1, model.plotWidthInches)} 1) translate(${-buildingLeft} 0)`}>
                  {parapetStyle !== 'roof-railing-parapet' &&
                    !isParapet7(parapetStyle) &&
                    parapetStyle !== 'parapet-with-cutout' && (
                      <rect
                        x={buildingLeft}
                        y={parapetTopY}
                        width={buildingW}
                        height={parapetPx}
                        fill={isClayMode ? '#FFFFFF' : '#F8F5EE'}
                        stroke={finishTokens.inkProfile}
                        strokeWidth={finishTokens.swProfile}
                        data-canvas-bg="true"
                      />
                    )}

                  {isParapet7(parapetStyle) && (
                    <Parapet7Svg style={parapetStyle} colors={parapetColors} clay={isClayMode} x={buildingLeft} y={parapetTopY} w={buildingW} h={parapetPx} />
                  )}
                  {parapetStyle === 'simple' && (
                    <>
                      {parapetPx >= 12 && (
                        <line
                          x1={buildingLeft}
                          y1={parapetTopY + Math.max(2, 2.5 * pxPerInch)}
                          x2={buildingRight}
                          y2={parapetTopY + Math.max(2, 2.5 * pxPerInch)}
                          stroke={finishTokens.inkHairline}
                          strokeWidth="0.7"
                          pointerEvents="none"
                        />
                      )}
                      {parapetPx >= 17 &&
                        buildingW >= 68 &&
                        visibleElements.length === 0 && (
                          <text
                            x={buildingLeft + buildingW / 2}
                            y={parapetTopY + parapetPx / 2 + 4}
                            textAnchor="middle"
                            fill={isClayMode ? '#7E848E' : '#857763'}
                            fontSize={Math.min(10.5, labelFontSize)}
                            fontFamily="Plus Jakarta Sans, sans-serif"
                            fontWeight={500}
                            pointerEvents="none"
                          >
                            Parapet
                          </text>
                        )}
                    </>
                  )}

                  {parapetStyle === 'layered-cornice' && (() => {
                    const t1H = Math.max(2, parapetPx * 0.14);
                    const t2H = Math.max(2, parapetPx * 0.15);
                    const t3H = Math.max(2, parapetPx * 0.13);
                    const corniceBottomY = parapetTopY + t1H + t2H + t3H;
                    const inset2 = Math.min(4, buildingW * 0.015);
                    const inset3 = Math.min(8, buildingW * 0.03);
                    return (
                      <g pointerEvents="none">
                        <rect
                          x={buildingLeft}
                          y={parapetTopY}
                          width={buildingW}
                          height={t1H}
                          fill="#FFFFFF"
                          stroke={finishTokens.inkProfile}
                          strokeWidth={finishTokens.swDetail}
                        />
                        <rect
                          x={buildingLeft + inset2}
                          y={parapetTopY + t1H}
                          width={Math.max(4, buildingW - inset2 * 2)}
                          height={t2H}
                          fill={isClayMode ? '#F1F2F4' : '#F4EEE1'}
                          stroke={finishTokens.inkDetail}
                          strokeWidth={finishTokens.swHairline}
                        />
                        <rect
                          x={buildingLeft + inset3}
                          y={parapetTopY + t1H + t2H}
                          width={Math.max(4, buildingW - inset3 * 2)}
                          height={t3H}
                          fill={isClayMode ? '#E4E7EC' : '#E9E0CF'}
                          stroke={finishTokens.inkDetail}
                          strokeWidth={finishTokens.swHairline}
                        />
                        <rect
                          x={buildingLeft + inset3}
                          y={corniceBottomY}
                          width={Math.max(4, buildingW - inset3 * 2)}
                          height={3.5}
                          fill={archSvgUrl(uid, 'arch-ao-top')}
                          fillOpacity={0.5}
                        />
                      </g>
                    );
                  })()}

                  {parapetStyle === 'decorative' && (() => {
                    const copingH = Math.max(2.2, parapetPx * 0.16);
                    const bandH = Math.max(5, parapetPx * 0.5);
                    const bandTopY = parapetTopY + copingH;
                    const bandBotY = bandTopY + bandH;
                    const targetPitch = Math.max(12, 16 * pxPerInch);
                    const count = Math.max(
                      4,
                      Math.floor(buildingW / targetPitch)
                    );
                    const cellW = buildingW / count;
                    const padX = Math.max(1.6, cellW * 0.16);
                    const padY = Math.max(1.4, bandH * 0.16);

                    return (
                      <g pointerEvents="none">
                        <rect
                          x={buildingLeft}
                          y={parapetTopY}
                          width={buildingW}
                          height={copingH}
                          fill={isClayMode ? '#FFFFFF' : '#F7F1E5'}
                          stroke={finishTokens.inkProfile}
                          strokeWidth={finishTokens.swDetail}
                        />
                        <rect
                          x={buildingLeft}
                          y={bandTopY}
                          width={buildingW}
                          height={bandH}
                          fill={isClayMode ? '#F3F4F6' : '#FAF6ED'}
                          stroke={finishTokens.inkDetail}
                          strokeWidth={finishTokens.swHairline}
                        />
                        {Array.from({ length: count }).map((_, idx) => {
                          const cx0 = buildingLeft + idx * cellW;
                          const mx = cx0 + padX;
                          const my = bandTopY + padY;
                          const mw = Math.max(2, cellW - padX * 2);
                          const mh = Math.max(2, bandH - padY * 2);
                          const midX = mx + mw / 2;
                          const midY = my + mh / 2;
                          return (
                            <g key={`parapet-pat-${idx}`}>
                              <rect
                                x={mx}
                                y={my}
                                width={mw}
                                height={mh}
                                fill="#FFFFFF"
                                stroke={finishTokens.inkDetail}
                                strokeWidth={finishTokens.swHairline}
                              />
                              {mw >= 6 && mh >= 5 && (
                                <polygon
                                  points={`${midX},${my + 1} ${mx + mw - 1},${midY} ${midX},${my + mh - 1} ${mx + 1},${midY}`}
                                  fill={isClayMode ? '#DDE0E6' : '#E9E0CF'}
                                  stroke={finishTokens.inkHairline}
                                  strokeWidth="0.6"
                                />
                              )}
                            </g>
                          );
                        })}
                        <line
                          x1={buildingLeft}
                          y1={bandBotY + Math.max(1.5, parapetPx * 0.08)}
                          x2={buildingRight}
                          y2={bandBotY + Math.max(1.5, parapetPx * 0.08)}
                          stroke={finishTokens.inkHairline}
                          strokeWidth="0.75"
                        />
                      </g>
                    );
                  })()}

                  {parapetStyle === 'horizontal-bands' && (() => {
                    const band1Y = parapetTopY;
                    const band1H = Math.max(2.5, parapetPx * 0.24);
                    const band2Y = parapetTopY + parapetPx * 0.36;
                    const band2H = Math.max(2, parapetPx * 0.16);
                    const band3Y = parapetTopY + parapetPx * 0.64;
                    const band3H = Math.max(2, parapetPx * 0.16);

                    return (
                      <g pointerEvents="none">
                        <rect
                          x={buildingLeft}
                          y={band1Y}
                          width={buildingW}
                          height={band1H}
                          fill={isClayMode ? '#F4F5F7' : '#EDE4D3'}
                          stroke={finishTokens.inkProfile}
                          strokeWidth={finishTokens.swDetail}
                        />
                        <rect
                          x={buildingLeft}
                          y={band2Y}
                          width={buildingW}
                          height={band2H}
                          fill={isClayMode ? '#FFFFFF' : '#F4EEE1'}
                          stroke={finishTokens.inkDetail}
                          strokeWidth={finishTokens.swHairline}
                        />
                        <rect
                          x={buildingLeft}
                          y={band3Y}
                          width={buildingW}
                          height={band3H}
                          fill={isClayMode ? '#E8EAEE' : '#EDE4D3'}
                          stroke={finishTokens.inkDetail}
                          strokeWidth={finishTokens.swHairline}
                        />
                      </g>
                    );
                  })()}

                  {parapetStyle === 'three-block' && (() => {
                    const copingH = Math.max(2.2, parapetPx * 0.14);
                    const innerTopY = parapetTopY + copingH;
                    const innerH = Math.max(4, terraceY - innerTopY);
                    const blockSize = Math.max(
                      4,
                      Math.min(innerH * 0.64, buildingW * 0.12)
                    );
                    const blockY = innerTopY + (innerH - blockSize) / 2;
                    const blockPositions = [0.22, 0.5, 0.78];

                    return (
                      <g pointerEvents="none">
                        <rect
                          x={buildingLeft}
                          y={parapetTopY}
                          width={buildingW}
                          height={copingH}
                          fill={isClayMode ? '#FFFFFF' : '#F4EEE1'}
                          stroke={finishTokens.inkProfile}
                          strokeWidth={finishTokens.swDetail}
                        />
                        {blockPositions.map((ratio, idx) => {
                          const bx =
                            buildingLeft + buildingW * ratio - blockSize / 2;
                          return (
                            <g key={`parapet-3block-${idx}`}>
                              <rect
                                x={bx + 1.5}
                                y={blockY + blockSize}
                                width={blockSize}
                                height={Math.min(2.4, blockSize * 0.18)}
                                fill={finishTokens.shadowUmbra}
                                fillOpacity={0.3}
                              />
                              <rect
                                x={bx}
                                y={blockY}
                                width={blockSize}
                                height={blockSize}
                                fill={isClayMode ? '#ECEEF2' : '#EDE4D3'}
                                stroke={finishTokens.inkProfile}
                                strokeWidth={finishTokens.swDetail}
                              />
                            </g>
                          );
                        })}
                      </g>
                    );
                  })()}

                  {parapetStyle === 'cutout' && (() => {
                    const copingH = Math.max(2.2, parapetPx * 0.14);
                    const innerTopY = parapetTopY + copingH;
                    const innerH = Math.max(4, terraceY - innerTopY);
                    const sqSize = Math.max(
                      4,
                      Math.min(innerH * 0.5, 14 * pxPerInch)
                    );
                    const sidePad = Math.max(sqSize * 0.9, 14 * pxPerInch);
                    const usableW = Math.max(sqSize, buildingW - sidePad * 2);
                    const targetPitch = Math.max(sqSize * 2.1, 28 * pxPerInch);
                    const count = Math.max(
                      3,
                      Math.min(
                        24,
                        Math.floor(
                          (usableW + (targetPitch - sqSize)) / targetPitch
                        )
                      )
                    );
                    const gap =
                      count > 1 ? (usableW - count * sqSize) / (count - 1) : 0;
                    const cutY = innerTopY + (innerH - sqSize) / 2;
                    const topRevealH = Math.min(
                      2.2,
                      Math.max(1, sqSize * 0.16)
                    );

                    return (
                      <g pointerEvents="none">
                        <rect
                          x={buildingLeft}
                          y={parapetTopY}
                          width={buildingW}
                          height={copingH}
                          fill={isClayMode ? '#FFFFFF' : '#F4EEE1'}
                          stroke={finishTokens.inkProfile}
                          strokeWidth={finishTokens.swDetail}
                        />
                        {Array.from({ length: count }).map((_, idx) => {
                          const cutX =
                            count === 1
                              ? buildingLeft + (buildingW - sqSize) / 2
                              : buildingLeft + sidePad + idx * (sqSize + gap);
                          return (
                            <g key={`parapet-cutout-${idx}`}>
                              <rect
                                x={cutX}
                                y={cutY}
                                width={sqSize}
                                height={sqSize}
                                fill={archSvgUrl(uid, 'cad-parapet-sky')}
                                stroke={finishTokens.inkProfile}
                                strokeWidth={finishTokens.swDetail}
                              />
                              {sqSize >= 5 && (
                                <rect
                                  x={cutX + 0.6}
                                  y={cutY + 0.6}
                                  width={Math.max(1, sqSize - 1.2)}
                                  height={topRevealH}
                                  fill={finishTokens.shadowUmbra}
                                  fillOpacity={0.32}
                                />
                              )}
                            </g>
                          );
                        })}
                      </g>
                    );
                  })()}

                  {parapetStyle === 'ms-louvered-parapet' && (() => {
                    const copingH = Math.max(
                      2.6,
                      Math.min(parapetPx * 0.14, 3.2 * pxPerInch)
                    );
                    const baseH = Math.max(
                      2.0,
                      Math.min(parapetPx * 0.11, 2.5 * pxPerInch)
                    );
                    const postW = Math.max(
                      2.2,
                      Math.min(buildingW * 0.03, 2.8 * pxPerInch)
                    );
                    const innerY = parapetTopY + copingH;
                    const innerH = Math.max(4, parapetPx - copingH - baseH);
                    const bayCount = Math.max(
                      2,
                      Math.min(
                        10,
                        Math.round(buildingW / Math.max(26, 48 * pxPerInch))
                      )
                    );
                    const usableW = Math.max(
                      6,
                      buildingW - postW * (bayCount + 1)
                    );
                    const bayW = usableW / bayCount;
                    const slatCount = Math.max(
                      4,
                      Math.min(
                        10,
                        Math.round(innerH / Math.max(3.6, 3.4 * pxPerInch))
                      )
                    );
                    const stepY = innerH / slatCount;
                    const bladeH = Math.max(1.1, stepY * 0.56);

                    return (
                      <g pointerEvents="none">
                        <rect
                          x={buildingLeft}
                          y={innerY}
                          width={buildingW}
                          height={innerH}
                          fill={isClayMode ? '#8C929C' : '#252A30'}
                          stroke={finishTokens.inkProfile}
                          strokeWidth={finishTokens.swDetail}
                        />
                        {Array.from({ length: bayCount }).map((_, b) => {
                          const bx = buildingLeft + postW + b * (bayW + postW);
                          return (
                            <g key={`parapet-mlp-bay-${b}`}>
                              {Array.from({ length: slatCount }).map((__, s) => (
                                <rect
                                  key={`parapet-mlp-slat-${b}-${s}`}
                                  x={bx}
                                  y={innerY + s * stepY + stepY * 0.14}
                                  width={bayW}
                                  height={bladeH}
                                  fill={isClayMode ? '#D8DCE2' : '#4C5054'}
                                  stroke={finishTokens.inkProfile}
                                  strokeWidth="0.55"
                                />
                              ))}
                            </g>
                          );
                        })}
                        {Array.from({ length: bayCount + 1 }).map((_, idx) => (
                          <rect
                            key={`parapet-mlp-post-${idx}`}
                            x={buildingLeft + idx * (bayW + postW)}
                            y={innerY}
                            width={postW}
                            height={innerH}
                            fill={isClayMode ? '#B4B9C2' : '#3B3F44'}
                            stroke={finishTokens.inkProfile}
                            strokeWidth="0.7"
                          />
                        ))}
                        <rect
                          x={buildingLeft - 1.5}
                          y={parapetTopY}
                          width={buildingW + 3}
                          height={copingH}
                          fill={isClayMode ? '#FFFFFF' : '#4C5054'}
                          stroke={finishTokens.inkProfile}
                          strokeWidth={finishTokens.swDetail}
                        />
                        <rect
                          x={buildingLeft}
                          y={terraceY - baseH}
                          width={buildingW}
                          height={baseH}
                          fill={isClayMode ? '#E5E7EB' : '#3B3F44'}
                          stroke={finishTokens.inkProfile}
                          strokeWidth={finishTokens.swDetail}
                        />
                      </g>
                    );
                  })()}

                  {parapetStyle === 'terrace-parapet-coping' && (() => {
                    const wallFill = isClayMode ? '#FFFFFF' : '#F4EFE4';
                    const copingH = Math.max(
                      3.5,
                      Math.min(parapetPx * 0.2, 5.2 * pxPerInch)
                    );
                    const copingOverhang = Math.min(
                      3.0,
                      Math.max(1.4, buildingW * 0.012)
                    );
                    const baseH = Math.max(
                      2.2,
                      Math.min(parapetPx * 0.11, 3.0 * pxPerInch)
                    );
                    const bodyY = parapetTopY + copingH;
                    const bodyH = Math.max(4, parapetPx - copingH - baseH);
                    const bayCount = Math.max(
                      2,
                      Math.min(
                        8,
                        Math.round(buildingW / Math.max(34, 52 * pxPerInch))
                      )
                    );
                    const padX = Math.max(5, buildingW * 0.035);
                    const padY = Math.max(3.2, bodyH * 0.18);
                    const gapX = Math.max(4.5, padX * 0.75);
                    const bayW = Math.max(
                      4,
                      (buildingW - padX * 2 - gapX * (bayCount - 1)) / bayCount
                    );
                    const bayH = Math.max(2.5, bodyH - padY * 2);

                    return (
                      <g pointerEvents="none">
                        <rect
                          x={buildingLeft}
                          y={bodyY}
                          width={buildingW}
                          height={bodyH}
                          fill={wallFill}
                          stroke={finishTokens.inkProfile}
                          strokeWidth={finishTokens.swProfile}
                        />
                        {Array.from({ length: bayCount }).map((_, idx) => (
                          <rect
                            key={`parapet-tpc-bay-${idx}`}
                            x={buildingLeft + padX + idx * (bayW + gapX)}
                            y={bodyY + padY}
                            width={bayW}
                            height={bayH}
                            fill="#000000"
                            fillOpacity={0.05}
                            stroke={finishTokens.inkHairline}
                            strokeWidth="0.7"
                          />
                        ))}
                        <rect
                          x={buildingLeft}
                          y={bodyY}
                          width={buildingW}
                          height={3}
                          fill={archSvgUrl(uid, 'arch-ao-top')}
                          fillOpacity={0.45}
                        />
                        <rect
                          x={buildingLeft}
                          y={terraceY - baseH}
                          width={buildingW}
                          height={baseH}
                          fill={wallFill}
                          stroke={finishTokens.inkDetail}
                          strokeWidth={finishTokens.swDetail}
                        />
                        <rect
                          x={buildingLeft - copingOverhang}
                          y={parapetTopY}
                          width={buildingW + copingOverhang * 2}
                          height={copingH}
                          fill={wallFill}
                          stroke={finishTokens.inkProfile}
                          strokeWidth={finishTokens.swProfile}
                        />
                      </g>
                    );
                  })()}

                  {parapetStyle === 'parapet-with-cutout' && (() => {
                    const wallFill = isClayMode ? '#FFFFFF' : '#F4EFE4';
                    const copingFill = isClayMode ? '#ECEEF2' : '#DFD8CA';
                    const revealFill = isClayMode ? '#AEB4BE' : '#B8B0A1';
                    const copingH = Math.min(
                      parapetPx * 0.16,
                      Math.max(3.2, 4.5 * pxPerInch)
                    );
                    const baseH = Math.min(
                      parapetPx * 0.11,
                      Math.max(2.4, 3.0 * pxPerInch)
                    );
                    const bodyY = parapetTopY + copingH;
                    const bodyH = Math.max(4, parapetPx - copingH - baseH);
                    const copingOverhang = Math.min(
                      2.5,
                      Math.max(1.2, buildingW * 0.01)
                    );
                    const cutoutCount = Math.max(
                      2,
                      Math.min(
                        8,
                        Math.round(buildingW / Math.max(36, 46 * pxPerInch))
                      )
                    );
                    const sidePierW = Math.max(6, buildingW * 0.055);
                    const midPierW = Math.max(5.5, buildingW * 0.048);
                    const totalPiersW =
                      sidePierW * 2 + midPierW * (cutoutCount - 1);
                    const cutW = Math.max(
                      8,
                      (buildingW - totalPiersW) / cutoutCount
                    );
                    const cutY = bodyY + bodyH * 0.22;
                    const cutH = Math.max(5, bodyH * 0.52);
                    const revealDepth = Math.max(
                      1.8,
                      Math.min(4, cutH * 0.16)
                    );
                    const cutouts = Array.from({ length: cutoutCount }).map(
                      (_, idx) => ({
                        cx: buildingLeft + sidePierW + idx * (cutW + midPierW),
                        cy: cutY,
                        cw: cutW,
                        ch: cutH,
                      })
                    );
                    const wallPath = [
                      `M ${buildingLeft} ${bodyY} H ${buildingRight} V ${bodyY + bodyH} H ${buildingLeft} Z`,
                      ...cutouts.map(
                        (c) =>
                          `M ${c.cx} ${c.cy} H ${c.cx + c.cw} V ${c.cy + c.ch} H ${c.cx} Z`
                      ),
                    ].join(' ');

                    return (
                      <g pointerEvents="none" data-canvas-bg="true">
                        <path
                          d={wallPath}
                          fill={wallFill}
                          fillRule="evenodd"
                          stroke={finishTokens.inkProfile}
                          strokeWidth={finishTokens.swProfile}
                        />
                        {cutouts.map((c, idx) => (
                          <g key={`parapet-pwc-cut-${idx}`}>
                            <polygon
                              points={`${c.cx},${c.cy} ${c.cx + c.cw},${c.cy} ${c.cx + c.cw - revealDepth * 0.6},${c.cy + revealDepth} ${c.cx + revealDepth * 0.6},${c.cy + revealDepth}`}
                              fill={revealFill}
                              stroke={finishTokens.inkDetail}
                              strokeWidth="0.6"
                            />
                            <polygon
                              points={`${c.cx},${c.cy} ${c.cx + revealDepth * 0.6},${c.cy + revealDepth} ${c.cx + revealDepth * 0.6},${c.cy + c.ch} ${c.cx},${c.cy + c.ch}`}
                              fill={revealFill}
                              fillOpacity={0.65}
                              stroke={finishTokens.inkDetail}
                              strokeWidth="0.6"
                            />
                            <rect
                              x={c.cx}
                              y={c.cy}
                              width={c.cw}
                              height={c.ch}
                              fill="none"
                              stroke={finishTokens.inkProfile}
                              strokeWidth={finishTokens.swDetail}
                            />
                          </g>
                        ))}
                        <rect
                          x={buildingLeft - copingOverhang}
                          y={parapetTopY}
                          width={buildingW + copingOverhang * 2}
                          height={copingH}
                          fill={copingFill}
                          stroke={finishTokens.inkProfile}
                          strokeWidth={finishTokens.swProfile}
                        />
                        <rect
                          x={buildingLeft}
                          y={terraceY - baseH}
                          width={buildingW}
                          height={baseH}
                          fill={copingFill}
                          stroke={finishTokens.inkProfile}
                          strokeWidth={finishTokens.swDetail}
                        />
                      </g>
                    );
                  })()}

                  {parapetStyle === 'roof-railing-parapet' && (() => {
                    const wallFill = isClayMode ? '#FFFFFF' : '#F4EFE4';
                    const copingFill = isClayMode ? '#E5E7EB' : '#DFD8CA';
                    const msFill = isClayMode ? '#6B7280' : '#2F3640';
                    const railingH = parapetPx * 0.48;
                    const copingH = Math.max(2.8, parapetPx * 0.11);
                    const copingY = parapetTopY + railingH;
                    const dwarfY = copingY + copingH;
                    const dwarfH = Math.max(4, terraceY - dwarfY);
                    const copingOverhang = Math.min(
                      2.2,
                      Math.max(1, buildingW * 0.008)
                    );
                    const handrailH = Math.max(2.2, railingH * 0.14);
                    const botRailH = Math.max(1.5, railingH * 0.09);
                    const botRailY =
                      copingY - Math.max(2.8, railingH * 0.16) - botRailH;
                    const postW = Math.max(
                      2.0,
                      Math.min(4.2, buildingW * 0.015)
                    );
                    const postCount = Math.max(
                      3,
                      Math.min(
                        12,
                        Math.round(buildingW / Math.max(26, 40 * pxPerInch)) + 1
                      )
                    );
                    const postStartX = buildingLeft + postW * 0.6;
                    const postEndX = buildingRight - postW * 1.6;
                    const postSpan = Math.max(1, postEndX - postStartX);
                    const postXs = Array.from({ length: postCount }, (_, i) =>
                      postCount === 1
                        ? buildingLeft + buildingW / 2 - postW / 2
                        : postStartX + (postSpan * i) / (postCount - 1)
                    );
                    const balustersPerBay = 4;
                    const balusterSw = Math.max(0.9, postW * 0.36);

                    return (
                      <g pointerEvents="none" data-canvas-bg="true">
                        {postXs.slice(0, -1).map((px1, bayIdx) => {
                          const px2 = postXs[bayIdx + 1];
                          const innerStart = px1 + postW;
                          const innerSpan = Math.max(0, px2 - innerStart);
                          return Array.from({ length: balustersPerBay }).map(
                            (__, bIdx) => {
                              const bx =
                                innerStart +
                                (innerSpan * (bIdx + 1)) /
                                  (balustersPerBay + 1);
                              return (
                                <line
                                  key={`parapet-rrp-bal-${bayIdx}-${bIdx}`}
                                  x1={bx}
                                  y1={parapetTopY + handrailH}
                                  x2={bx}
                                  y2={botRailY}
                                  stroke={msFill}
                                  strokeWidth={balusterSw}
                                />
                              );
                            }
                          );
                        })}
                        <rect
                          x={buildingLeft + postW * 0.6}
                          y={botRailY}
                          width={Math.max(4, buildingW - postW * 1.2)}
                          height={botRailH}
                          fill={msFill}
                          stroke={finishTokens.inkProfile}
                          strokeWidth="0.6"
                        />
                        {postXs.map((px, idx) => (
                          <rect
                            key={`parapet-rrp-post-${idx}`}
                            x={px}
                            y={parapetTopY + handrailH}
                            width={postW}
                            height={Math.max(
                              2,
                              copingY - (parapetTopY + handrailH)
                            )}
                            fill={msFill}
                            stroke={finishTokens.inkProfile}
                            strokeWidth="0.65"
                          />
                        ))}
                        <rect
                          x={buildingLeft}
                          y={parapetTopY}
                          width={buildingW}
                          height={handrailH}
                          fill={msFill}
                          stroke={finishTokens.inkProfile}
                          strokeWidth={finishTokens.swDetail}
                        />
                        <rect
                          x={buildingLeft}
                          y={dwarfY}
                          width={buildingW}
                          height={dwarfH}
                          fill={wallFill}
                          stroke={finishTokens.inkProfile}
                          strokeWidth={finishTokens.swProfile}
                        />
                        <rect
                          x={buildingLeft - copingOverhang}
                          y={copingY}
                          width={buildingW + copingOverhang * 2}
                          height={copingH}
                          fill={copingFill}
                          stroke={finishTokens.inkProfile}
                          strokeWidth={finishTokens.swDetail}
                        />
                      </g>
                    );
                  })()}
                </g>
                )}
              </g>

              {/* ==============================================================
                  PLACED FACADE ELEMENTS LAYER (All 240 Elements Automatically
                  Enhanced via Centralized 2.5D Depth, Material & Plant Engine)
                  ============================================================== */}
              <g clipPath={cutClip}>
                {/* Pass 1: Recessed balcony outer openings, frames, soffits, side reveals & back walls */}
                {visibleElements.map((el) => {
                  if (el.kind !== 'balcony') return null;
                  const ex = xAt(el.xInches);
                  const ey = yAt(el.yInches + el.heightInches);
                  const ew = el.widthInches * pxPerInch;
                  const eh = el.heightInches * pxPerInch;
                  const elColor = el.color ?? DEFAULT_ELEMENT_COLOR;
                  const elDepthOn = elementDepthOn(depthOn, el.depthOverride);
                  const depthVal = elDepthOn
                    ? (el.depthShadow ?? getDefaultDepthForKind(el.kind))
                    : 0;

                  return (<g key={`${el.id}-recess-copies`}>{arrayCopies(el).map((copy) => (
                    <g
                      key={`${copy.id}-recess`}
                      transform={`translate(${(copy.xInches - el.xInches) * pxPerInch} 0)`}
                      data-depth-flat={elDepthOn ? 'false' : 'true'}
                      style={{ cursor: 'move', touchAction: 'none' }}
                      onPointerDown={(e) => startMove(e, el)}
                      onPointerMove={handleElementPointerMove}
                      onPointerUp={handleElementPointerUp}
                      onPointerCancel={handleElementPointerUp}
                      onDoubleClick={(e) => handleDoubleClickElement(e, el)}
                    >
                      <ArchElementDepthBackdrop
                        kind={el.kind}
                        style={el.style}
                        x={ex}
                        y={ey}
                        width={ew}
                        height={eh}
                        pxPerInch={pxPerInch}
                        color={elColor}
                        depthShadow={depthVal}
                        mode={activeFinish}
                        sunSettings={activeSun}
                        hideSoffitLeds={hasSlabLeds}
                        vanishX={vanishX}
                        horizonY={horizonY}
                      />
                      <g
                        data-arch-element-body="true"
                        data-arch-role="recessed-opening"
                        transform={
                          el.mirrored || el.flippedVertical
                            ? elementFlipTransform(el, ex, ey, ew, eh)
                            : undefined
                        }
                      >
                        <ElementDrawing
                          kind={el.kind}
                          style={el.style}
                          borderStyle={el.borderStyle}
                          railingStyle={el.railingStyle}
                          frameStyle={el.frameStyle}
                          balconyPart="recess"
                          recessDepthInches={elDepthOn ? el.recessDepthInches : 0}
                          x={ex}
                          y={ey}
                          width={ew}
                          height={eh}
                          pxPerInch={pxPerInch}
                          color={isClayMode ? '#FFFFFF' : elColor}
                          secondaryColor={el.secondaryColor}
                          accentColor={el.accentColor}
                          dynamicParams={el.dynamicParams}
                          hideArrows={isPresentationSheet}
                        />
                      </g>
                    </g>
                    ))}</g>
                  );
                })}

                {/* Pass 2: Building elements (non-balcony, non-compound, non-ground-foreground) */}
                {visibleElements.map((el) => {
                  if (
                    el.kind === 'balcony' ||
                    isCompoundElementKind(el.kind) ||
                    isGroundForegroundEl(el)
                  ) {
                    return null;
                  }
                  return renderStandardElement(el);
                })}

                {/* Pass 3: Front-plane balcony railings in front of overlapping elements */}
                {visibleElements.map((el) => {
                  if (el.kind !== 'balcony') return null;
                  const ex = xAt(el.xInches);
                  const ey = yAt(el.yInches + el.heightInches);
                  const ew = el.widthInches * pxPerInch;
                  const eh = el.heightInches * pxPerInch;
                  const isSelected = selectedIdSet.has(el.id);
                  const showCanvasLabel =
                    el.isCustomLabel && editingLabelId !== el.id && ew >= 24;
                  const elColor = el.color ?? DEFAULT_ELEMENT_COLOR;
                  const elDepthOn = elementDepthOn(depthOn, el.depthOverride);
                  const depthVal = elDepthOn
                    ? (el.depthShadow ?? getDefaultDepthForKind(el.kind))
                    : 0;

                  return (<g key={`${el.id}-railing-copies`}>{arrayCopies(el).map((copy) => (
                    <g
                      key={`${copy.id}-railing`}
                      transform={`translate(${(copy.xInches - el.xInches) * pxPerInch} 0)`}
                      data-depth-flat={elDepthOn ? 'false' : 'true'}
                      style={{ cursor: 'move', touchAction: 'none' }}
                      onPointerDown={(e) => startMove(e, el)}
                      onPointerMove={handleElementPointerMove}
                      onPointerUp={handleElementPointerUp}
                      onPointerCancel={handleElementPointerUp}
                      onDoubleClick={(e) => handleDoubleClickElement(e, el)}
                    >
                      <g
                        data-arch-element-body="true"
                        data-arch-role="open-screen"
                        transform={
                          el.mirrored || el.flippedVertical
                            ? elementFlipTransform(el, ex, ey, ew, eh)
                            : undefined
                        }
                      >
                        <ElementDrawing
                          kind={el.kind}
                          style={el.style}
                          borderStyle={el.borderStyle}
                          railingStyle={el.railingStyle}
                          frameStyle={el.frameStyle}
                          balconyPart="railing"
                          x={ex}
                          y={ey}
                          width={ew}
                          height={eh}
                          pxPerInch={pxPerInch}
                          color={isClayMode ? '#FFFFFF' : elColor}
                          secondaryColor={el.secondaryColor}
                          accentColor={el.accentColor}
                          dynamicParams={el.dynamicParams}
                          hideArrows={isPresentationSheet}
                        />
                      </g>
                      <ArchElementDepthOverlay
                        kind={el.kind}
                        style={el.style}
                        x={ex}
                        y={ey}
                        width={ew}
                        height={eh}
                        pxPerInch={pxPerInch}
                        color={elColor}
                        depthShadow={depthVal}
                        mode={activeFinish}
                        sunSettings={activeSun}
                        vanishX={vanishX}
                        horizonY={horizonY}
                      />

                      <DynamicOverlay el={copy} x={ex} y={ey} width={ew} height={eh} />
                      <ParityOverlay2D el={copy} x={ex} y={ey} width={ew} height={eh} pxPerInch={pxPerInch} />

                      {showCanvasLabel && (
                        <g pointerEvents="none">
                          {(() => {
                            const textWidth = Math.min(
                              Math.max(46, el.label.length * 6.2 + 10),
                              Math.max(ew + 36, 120)
                            );
                            const labelCenterX = ex + ew / 2;
                            const insideElement = eh >= 26;
                            const labelCenterY = insideElement
                              ? ey + eh / 2
                              : ey - 9;

                            return (
                              <>
                                <rect
                                  x={labelCenterX - textWidth / 2}
                                  y={labelCenterY - 8}
                                  width={textWidth}
                                  height={16}
                                  rx={2}
                                  fill="#FFFFFF"
                                  fillOpacity={0.92}
                                  stroke={isSelected ? '#1D4ED8' : '#D9CEBB'}
                                  strokeWidth="0.75"
                                />
                                <text
                                  x={labelCenterX}
                                  y={labelCenterY + 3.5}
                                  textAnchor="middle"
                                  fill="#2B2620"
                                  fontFamily="Plus Jakarta Sans, sans-serif"
                                  fontSize={10}
                                  fontWeight={500}
                                >
                                  {el.label}
                                </text>
                              </>
                            );
                          })()}
                        </g>
                      )}
                    </g>
                    ))}</g>
                  );
                })}
              </g>

              {/* Pass 3.5: Structural slabs IN FRONT of elements — a slab is
                  never cut by windows/cladding/balconies (v17.4 defect).
                  Slab width = union of floor below + floor above + overhang,
                  with visible soffit underside, side returns and contact
                  shadow on the wall below (Ref-1 3D-in-2D clarity). */}
              <g pointerEvents="none" data-slab-geometry="true">
                {model.floors.map((floor) => {
                  const ceilingY = yAt(floor.ceilingLevelInches);
                  const slabTopY = yAt(floor.slabTopInches);
                  const slabH = Math.max(1.5, ceilingY - slabTopY);
                  const sLeft = xAt(floor.slabLeftInches);
                  const sRight = xAt(floor.slabRightInches);
                  const sW = sRight - sLeft;
                  const depthIn = floor.slabFrontProjectionInches + floor.frontSetbackInches;
                  const soffitPx = depthIn > 0 ? Math.min(26, depthIn * pxPerInch * 0.55) : 0;
                  const projLeftX = sLeft + (vanishX - sLeft) * (soffitPx / Math.max(100, horizonY - ceilingY));
                  const projRightX = sRight + (vanishX - sRight) * (soffitPx / Math.max(100, horizonY - ceilingY));
                  const shadowH = Math.min(30, 6 + depthIn * pxPerInch * 0.8);
                  const above = model.floors[floor.index + 1];
                  return (
                    <g key={`slab-${floor.code}`}>
                      {/* contact shadow under slab on wall below */}
                      <rect x={sLeft} y={ceilingY} width={sW} height={shadowH} fill={archSvgUrl(uid, 'arch-ao-top')} fillOpacity={isClayMode ? 0.5 : 0.62} style={{ mixBlendMode: 'multiply' }} />
                      {/* soffit underside plane (receding trapezoid / curved arc) */}
                      {soffitPx > 2 && (floor.slabSoffit === 'curved' ? (
                        <path d={`M ${sLeft} ${ceilingY} L ${sRight} ${ceilingY} L ${projRightX} ${ceilingY + soffitPx} Q ${(projLeftX + projRightX) / 2} ${ceilingY + soffitPx * 1.35} ${projLeftX} ${ceilingY + soffitPx} Z`}
                          fill={isClayMode ? '#E4E7EC' : '#C9A87C'} fillOpacity={0.95} stroke={finishTokens.inkDetail} strokeWidth={finishTokens.swHairline} />
                      ) : (
                        <polygon points={`${sLeft},${ceilingY} ${sRight},${ceilingY} ${projRightX},${ceilingY + soffitPx} ${projLeftX},${ceilingY + soffitPx}`}
                          fill={isClayMode ? '#E4E7EC' : floor.slabSoffit === 'wood' ? '#B07B4F' : '#D8D0C2'}
                          stroke={finishTokens.inkDetail} strokeWidth={finishTokens.swHairline} />
                      ))}
                      {floor.slabSoffit === 'wood' && soffitPx > 4 && !isClayMode &&
                        Array.from({ length: Math.max(2, Math.floor(sW / 26)) }).map((_, gi, arr) => {
                          const gx = sLeft + ((gi + 1) * sW) / (arr.length + 1);
                          const projGx = gx + (vanishX - gx) * (soffitPx / Math.max(100, horizonY - ceilingY));
                          return <line key={gi} x1={gx} y1={ceilingY} x2={projGx} y2={ceilingY + soffitPx} stroke="#7C4F2A" strokeWidth={0.7} strokeOpacity={0.65} />;
                        })}
                      {/* slab fascia band, full union width */}
                      <rect x={sLeft} y={slabTopY} width={sW} height={slabH}
                        fill={isClayMode ? '#FFFFFF' : archSvgUrl(uid, 'cad-slab-hatch')}
                        stroke={finishTokens.inkProfile} strokeWidth={finishTokens.swDetail} />
                      <line x1={sLeft} y1={slabTopY + 0.8} x2={sRight} y2={slabTopY + 0.8} stroke="#FFFFFF" strokeWidth={1} strokeOpacity={0.75} />
                      <rect x={sLeft} y={ceilingY + soffitPx} width={sW} height={shadowH * 0.9} fill={archSvgUrl(uid, 'arch-soft-cast')} pointerEvents="none" style={{ mixBlendMode: 'multiply' }} />
                      {/* side returns where floor above is narrower/wider */}
                      {above && Math.abs(above.leftInches - floor.leftInches) > 1 && (
                        <polygon points={`${xAt(Math.min(floor.leftInches, above.leftInches))},${slabTopY} ${xAt(Math.max(floor.leftInches, above.leftInches))},${slabTopY} ${xAt(Math.max(floor.leftInches, above.leftInches)) + (projLeftX - sLeft) * 0.5},${slabTopY - Math.max(3, soffitPx * 0.45)} ${xAt(Math.min(floor.leftInches, above.leftInches)) + (projLeftX - sLeft) * 0.5},${slabTopY - Math.max(3, soffitPx * 0.45)}`}
                          fill="#E9E2D2" fillOpacity={0.9} stroke={finishTokens.inkHairline} strokeWidth={0.6} />
                      )}
                      {above && Math.abs(above.rightInches - floor.rightInches) > 1 && (
                        <polygon points={`${xAt(Math.min(floor.rightInches, above.rightInches))},${slabTopY} ${xAt(Math.max(floor.rightInches, above.rightInches))},${slabTopY} ${xAt(Math.max(floor.rightInches, above.rightInches)) + (projRightX - sRight) * 0.5},${slabTopY - Math.max(3, soffitPx * 0.45)} ${xAt(Math.min(floor.rightInches, above.rightInches)) + (projRightX - sRight) * 0.5},${slabTopY - Math.max(3, soffitPx * 0.45)}`}
                          fill="#DDD3BE" fillOpacity={0.9} stroke={finishTokens.inkHairline} strokeWidth={0.6} />
                      )}
                    </g>
                  );
                })}
              </g>

              {/* Pass 3.6: Foreground Cascading Balcony Vines */}
              <g pointerEvents="none">
                {visibleElements.map((el) => {
                  if (!/terrace-glass-planter-railing|cascading-balcony-planter|tpl-balcony-planter|planter-box|roof-terrace-planter/.test(el.kind)) return null;
                  if (el.yInches < model.plinthTopInches + 48) return null;
                  const ex = xAt(el.xInches);
                  const ey = yAt(el.yInches + el.heightInches);
                  const ew = el.widthInches * pxPerInch;
                  const eh = el.heightInches * pxPerInch;
                  const topY = ey + eh;
                  return (
                    <ArchCascadingVines
                      key={`vines-${el.id}`}
                      x={ex}
                      topY={topY}
                      width={ew}
                      maxDrop={Math.max(12, 36 * pxPerInch)}
                      seed={el.xInches + el.yInches}
                      mode={activeFinish}
                    />
                  );
                })}
              </g>

              {/* Outer silhouette (suppressed in Photoreal & when elements frame the facade) */}
              {!finishTokens.hideMassingOutlines && visibleElements.length === 0 && (
                <rect
                  x={buildingLeft}
                  y={parapetTopY}
                  width={buildingW}
                  height={buildingH}
                  fill="none"
                  stroke={finishTokens.inkProfile}
                  strokeWidth={finishTokens.swProfile * 1.1}
                  pointerEvents="none"
                />
              )}

              {/* Pass 3.55 (v17.94): cut return edge only — the void above
                  is blank background (clipped), no hatch, no slab, no
                  parapet across it. Optional small label + warnings for
                  building elements placed inside the void. */}
              {hasCut && (
                <g pointerEvents="none" data-footprint-cut="true">
                  {model.floors.map((floor) => {
                    const iv = cutIntervalOnSide(floor, side, model.plotWidthInches, model.plotWidthInches);
                    if (!iv) return null;
                    const atStart = iv.start <= floor.leftInches + 1 || iv.start <= 1;
                    const innerX = xAt(atStart ? iv.end : iv.start);
                    const outerX = xAt(atStart ? iv.start : iv.end);
                    const yBot = yAt(floor.index === 0 ? 0 : floor.floorLevelInches);
                    const yTop = yAt(floor.isTopFloor ? model.parapetTopInches : floor.slabTopInches);
                    const slant = floor.footprintShape === 'slant-cut';
                    const cutW = iv.end - iv.start;
                    return (
                      <g key={`cut-edge-${floor.code}`}>
                        <line x1={innerX} y1={yBot} x2={innerX} y2={yTop} stroke={finishTokens.inkProfile} strokeWidth={finishTokens.swProfile} />
                        {slant && <line x1={outerX} y1={yBot} x2={innerX} y2={yAt(floor.ceilingLevelInches)} stroke="#94A3B8" strokeWidth={1} strokeDasharray="5 4" />}
                        {floor.showCutLabel && cutW * pxPerInch > 64 && (
                          <text x={(innerX + outerX) / 2} y={(yBot + yTop) / 2} textAnchor="middle" fontSize={8.5} fontWeight={600} fill="#94A3B8" fontFamily="Plus Jakarta Sans, sans-serif">
                            {slant ? `SLANT ${floor.slantAngleDeg}° OPEN` : `OPEN ${formatInches(cutW)}`}
                          </text>
                        )}
                      </g>
                    );
                  })}
                  {cutWarnings.map((el) => (
                    <g key={`cut-warn-${el.id}`} data-cut-warning={el.kind}>
                      <rect x={xAt(el.xInches)} y={yAt(el.yInches + el.heightInches)} width={el.widthInches * pxPerInch} height={el.heightInches * pxPerInch} fill="none" stroke="#DC2626" strokeWidth={1.4} strokeDasharray="6 4" />
                      <text x={xAt(el.xInches + el.widthInches / 2)} y={yAt(el.yInches + el.heightInches) - 4} textAnchor="middle" fontSize={9} fontWeight={700} fill="#DC2626" fontFamily="Plus Jakarta Sans, sans-serif">⚠ in cut zone</text>
                    </g>
                  ))}
                </g>
              )}

              {/* Pass 4: Foreground Compound Zone elements at Ground Level */}
              <g>
                {visibleElements.map((el) =>
                  isCompoundElementKind(el.kind) ? renderStandardElement(el) : null
                )}
              </g>

              {/* Pass 5: Foreground landscape & floating entrance steps */}
              <g>
                {visibleElements.map((el) =>
                  isGroundForegroundEl(el) ? renderStandardElement(el) : null
                )}
              </g>

              {/* LIVE DROP PREVIEW */}
              {dropPreview && (
                <g pointerEvents="none" data-export-exclude="true">
                  {(() => {
                    const px = xAt(dropPreview.xInches);
                    const py = yAt(
                      dropPreview.yInches + dropPreview.heightInches
                    );
                    const pw = dropPreview.widthInches * pxPerInch;
                    const ph = dropPreview.heightInches * pxPerInch;
                    const dimText = `${dropPreview.label} · ${formatInches(dropPreview.widthInches)} × ${formatInches(dropPreview.heightInches)}`;
                    const tagW = Math.max(88, dimText.length * 6.2 + 14);
                    const tagX = Math.max(
                      8,
                      Math.min(size.width - tagW - 8, px + pw / 2 - tagW / 2)
                    );
                    const tagY = Math.max(10, py - 24);

                    return (
                      <>
                        <g opacity={0.7}>
                          {premiumOn && dropPreview.kind === 'window' ? (
                            <PremiumWindowSvg el={dropPreview} x={px} y={py} width={pw} height={ph} pxPerInch={pxPerInch} color={dropPreview.color ?? DEFAULT_ELEMENT_COLOR} />
                          ) : (
                          <ElementDrawing
                            kind={dropPreview.kind}
                            style={dropPreview.style}
                            borderStyle={dropPreview.borderStyle}
                            railingStyle={dropPreview.railingStyle}
                            frameStyle={dropPreview.frameStyle}
                            divisions={dropPreview.divisions}
                            curtainStyle={dropPreview.curtainStyle}
                            revealDepthInches={dropPreview.revealDepthInches}
                            recessDepthInches={dropPreview.recessDepthInches}
                            x={px}
                            y={py}
                            width={pw}
                            height={ph}
                            pxPerInch={pxPerInch}
                            color={dropPreview.color}
                            secondaryColor={dropPreview.secondaryColor}
                            accentColor={dropPreview.accentColor}
                            dynamicParams={dropPreview.dynamicParams}
                          />
                          )}
                          {premiumOn && dropPreview.kind !== 'window' && (
                            <PremiumElementOverlay el={dropPreview} x={px} y={py} width={pw} height={ph} pxPerInch={pxPerInch} color={dropPreview.color} />
                          )}
                        </g>
                        <rect
                          x={px}
                          y={py}
                          width={pw}
                          height={ph}
                          fill="#1D4ED8"
                          fillOpacity={0.09}
                          stroke="#1D4ED8"
                          strokeWidth="1.6"
                          strokeDasharray="4 3"
                        />
                        <rect
                          x={tagX}
                          y={tagY}
                          width={tagW}
                          height={18}
                          rx={3}
                          fill="#1D4ED8"
                        />
                        <text
                          x={tagX + tagW / 2}
                          y={tagY + 12.5}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontFamily="IBM Plex Mono, monospace"
                          fontSize={10}
                          fontWeight={500}
                        >
                          {dimText}
                        </text>
                      </>
                    );
                  })()}
                </g>
              )}

              {selectedIdSet.size > 1 && (
                <g pointerEvents="none" data-export-exclude="true">
                  {visibleElements.map((el) => {
                    if (!selectedIdSet.has(el.id) || el.id === selectedId) return null;
                    const mx = xAt(el.xInches);
                    const my = yAt(el.yInches + el.heightInches);
                    const mw = el.widthInches * pxPerInch;
                    const mh = el.heightInches * pxPerInch;
                    return (
                      <rect key={`msel-${el.id}`} x={mx - 0.75} y={my - 0.75} width={mw + 1.5} height={mh + 1.5}
                        fill="#1D4ED8" fillOpacity={0.05} stroke="#1D4ED8" strokeWidth="1.35" strokeDasharray="4 2" />
                    );
                  })}
                </g>
              )}
              {/* SELECTED ELEMENT CHROME & 4 CORNER RESIZE HANDLES */}
              {selectedElement && (
                <g data-export-exclude="true">
                  {(() => {
                    const sx = xAt(selectedElement.xInches);
                    const sy = yAt(
                      selectedElement.yInches + selectedElement.heightInches
                    );
                    const sw = selectedElement.widthInches * pxPerInch;
                    const sh = selectedElement.heightInches * pxPerInch;

                    const handles: Array<{
                      corner: ResizeCorner;
                      cx: number;
                      cy: number;
                      cursor: string;
                    }> = [
                      { corner: 'nw', cx: sx, cy: sy, cursor: 'nwse-resize' },
                      {
                        corner: 'ne',
                        cx: sx + sw,
                        cy: sy,
                        cursor: 'nesw-resize',
                      },
                      {
                        corner: 'sw',
                        cx: sx,
                        cy: sy + sh,
                        cursor: 'nesw-resize',
                      },
                      {
                        corner: 'se',
                        cx: sx + sw,
                        cy: sy + sh,
                        cursor: 'nwse-resize',
                      },
                    ];

                    return (
                      <>
                        <rect
                          x={sx - 0.75}
                          y={sy - 0.75}
                          width={sw + 1.5}
                          height={sh + 1.5}
                          fill="none"
                          stroke="#1D4ED8"
                          strokeWidth="1.6"
                          pointerEvents="none"
                        />
                        {handles.map((h) => (
                          <g
                            key={h.corner}
                            style={{ cursor: h.cursor, touchAction: 'none' }}
                            onPointerDown={(e) =>
                              startResize(e, selectedElement, h.corner)
                            }
                            onPointerMove={handleElementPointerMove}
                            onPointerUp={handleElementPointerUp}
                            onPointerCancel={handleElementPointerUp}
                          >
                            <rect
                              x={h.cx - 11}
                              y={h.cy - 11}
                              width={22}
                              height={22}
                              fill="transparent"
                            />
                            <rect
                              x={h.cx - 4.25}
                              y={h.cy - 4.25}
                              width={8.5}
                              height={8.5}
                              fill="#FFFFFF"
                              stroke="#1D4ED8"
                              strokeWidth="1.75"
                            />
                          </g>
                        ))}
                        {/* Dynamic-block grips (v17.70): ◆ stretch · ▶ state · ⇋ flip · ▦ array */}
                        {(() => {
                          const primary = getDynamicParams(selectedElement.kind).find((d) => d.primary);
                          const gy = sy - 18;
                          const grips: Array<{
                            id: string; gx: number; glyph: string; title: string;
                            onDown: (e: ReactPointerEvent<SVGGElement>) => void;
                          }> = [
                            {
                              id: 'stretch', gx: sx + sw / 2 - 54, glyph: '◆',
                              title: primary ? `Stretch: ${primary.label}` : 'Stretch',
                              onDown: (e) => startDynamicGrip(e, selectedElement, 'stretch'),
                            },
                            {
                              id: 'visibility', gx: sx + sw / 2 - 18, glyph: '▶',
                              title: `Visibility state: ${getDynamicState(selectedElement)} (click to cycle)`,
                              onDown: (e) => {
                                e.stopPropagation();
                                onBeginHistoryBatch?.();
                                onUpdateElement(selectedElement.id,
                                  { dynamicState: nextDynamicState(selectedElement) },
                                  { skipHistory: true });
                              },
                            },
                            {
                              id: 'flip', gx: sx + sw / 2 + 18, glyph: '⇋',
                              title: 'Flip left-right',
                              onDown: (e) => {
                                e.stopPropagation();
                                onBeginHistoryBatch?.();
                                onUpdateElement(selectedElement.id,
                                  { mirrored: selectedElement.mirrored ? undefined : true },
                                  { skipHistory: true });
                              },
                            },
                            {
                              id: 'array', gx: sx + sw / 2 + 54, glyph: '▦',
                              title: `Array repeat ×${clampDynamicArray(selectedElement.dynamicArray ?? 1)} (drag)`,
                              onDown: (e) => startDynamicGrip(e, selectedElement, 'array'),
                            },
                          ];
                          return (
                            <g data-dynamic-grips="true">
                              {grips.map((g) => (
                                <g key={g.id} data-dynamic-grip={g.id}
                                  style={{ cursor: g.id === 'stretch' || g.id === 'array' ? 'ew-resize' : 'pointer', touchAction: 'none' }}
                                  onPointerDown={g.onDown}
                                  onPointerMove={handleElementPointerMove}
                                  onPointerUp={handleElementPointerUp}
                                  onPointerCancel={handleElementPointerUp}>
                                  <title>{g.title}</title>
                                  <rect x={g.gx - 14} y={gy - 14} width={28} height={28} fill="transparent" />
                                  <rect x={g.gx - 9} y={gy - 9} width={18} height={18} rx={3}
                                    fill="#1D4ED8" stroke="#FFFFFF" strokeWidth={1.5} />
                                  <text x={g.gx} y={gy + 4} textAnchor="middle" fill="#FFFFFF"
                                    fontSize={11} fontWeight={700} pointerEvents="none">{g.glyph}</text>
                                </g>
                              ))}
                              <text x={sx + sw / 2} y={gy - 16} textAnchor="middle" fill="#1D4ED8"
                                fontSize={9.5} fontWeight={600} pointerEvents="none"
                                paintOrder="stroke" stroke="#FFFFFF" strokeWidth={3}>
                                {primary ? `${primary.label}: ${getDynamicValue(selectedElement, primary)}${primary.unit}` : ''}
                                {` · ${getDynamicState(selectedElement)} · ×${clampDynamicArray(selectedElement.dynamicArray ?? 1)}`}
                              </text>
                            </g>
                          );
                        })()}
                      </>
                    );
                  })()}
                </g>
              )}

              {/* FLOOR LABELS — only shown when canvas is sparse or presentation callouts are off */}
              {!hideText && !showCallouts && visibleElements.length === 0 && (
                <g pointerEvents="none">
                  {model.floors.map((floor) => {
                    const floorBottomY = yAt(floor.floorLevelInches);
                    const ceilingY = yAt(floor.ceilingLevelInches);
                    const clearH = floorBottomY - ceilingY;
                    const centerX = buildingLeft + buildingW / 2;
                    const centerY = ceilingY + clearH / 2;
                    const useShortName = buildingW < 110;
                    const showClearSubtext = clearH >= 42 && buildingW >= 115;
                    const wallFill =
                      floorColors[floor.index] ?? DEFAULT_WALL_COLOR;
                    const wallIsDark = !isClayMode && isDarkHex(wallFill);
                    if (clearH < 18 || buildingW < 40) return null;
                    return (
                      <g key={`floor-label-${floor.code}`}>
                        <text
                          x={centerX}
                          y={showClearSubtext ? centerY - 2 : centerY + 4}
                          textAnchor="middle"
                          fill={wallIsDark ? '#FAF6ED' : '#453D33'}
                          fontSize={clearH < 28 ? 10 : isCompact ? 11 : 12}
                          fontFamily="Plus Jakarta Sans, sans-serif"
                          fontWeight={500}
                          paintOrder="stroke"
                          stroke={wallIsDark ? '#241F19' : '#FFFFFF'}
                          strokeWidth={3.5}
                          strokeLinejoin="round"
                        >
                          {useShortName ? floor.code : floor.name}
                        </text>
                        {showClearSubtext && (
                          <text
                            x={centerX}
                            y={centerY + 13}
                            textAnchor="middle"
                            fill={wallIsDark ? '#D9CEBB' : '#857763'}
                            fontSize={10}
                            fontFamily="IBM Plex Mono, monospace"
                            paintOrder="stroke"
                            stroke={wallIsDark ? '#241F19' : '#FFFFFF'}
                            strokeWidth={3.5}
                            strokeLinejoin="round"
                          >
                            {formatInches(floor.clearHeightInches)} clear
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              )}
            </g>

            {/* CANVAS-ONLY DATUM GUIDE LINES */}
            {!fixedSize &&
              (datumSettings.showPlinthGuide ||
                datumSettings.showSillGuide ||
                datumSettings.showLintelGuide) && (
                <g
                  pointerEvents="none"
                  data-export-exclude="true"
                  data-sheet-exclude="true"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize={9}
                >
                  {(() => {
                    const guideLeft = buildingLeft - 14;
                    const guideRight = buildingRight + 14;
                    return (
                      <>
                        {datumSettings.showPlinthGuide && (
                          <g>
                            <line
                              x1={guideLeft}
                              y1={plinthTopY}
                              x2={guideRight}
                              y2={plinthTopY}
                              stroke="#D97706"
                              strokeWidth="1.15"
                              strokeDasharray="6 3"
                              opacity="0.9"
                            />
                            <text
                              x={buildingRight - 4}
                              y={plinthTopY - 3}
                              textAnchor="end"
                              fill="#B45309"
                              fontWeight={600}
                              paintOrder="stroke"
                              stroke="#FFFFFF"
                              strokeWidth="3"
                              strokeLinejoin="round"
                            >
                              PLINTH {formatDatumLevel(model.plinthTopInches)}
                            </text>
                          </g>
                        )}

                        {datumSettings.showSillGuide &&
                          model.floors.map((floor) => {
                            const sillLevel =
                              floor.floorLevelInches +
                              datumSettings.sillHeightInches;
                            if (sillLevel > floor.ceilingLevelInches)
                              return null;
                            const sy = yAt(sillLevel);
                            return (
                              <g key={`guide-sill-${floor.code}`}>
                                <line
                                  x1={guideLeft}
                                  y1={sy}
                                  x2={guideRight}
                                  y2={sy}
                                  stroke="#0D9488"
                                  strokeWidth="1"
                                  strokeDasharray="5 3"
                                  opacity="0.85"
                                />
                                <text
                                  x={buildingLeft + 4}
                                  y={sy - 2.5}
                                  textAnchor="start"
                                  fill="#0F766E"
                                  fontWeight={600}
                                  paintOrder="stroke"
                                  stroke="#FFFFFF"
                                  strokeWidth="3"
                                  strokeLinejoin="round"
                                >
                                  SILL{' '}
                                  {formatInches(datumSettings.sillHeightInches)}{' '}
                                  ({floor.code})
                                </text>
                              </g>
                            );
                          })}

                        {datumSettings.showLintelGuide &&
                          model.floors.map((floor) => {
                            const lintelLevel =
                              floor.floorLevelInches +
                              datumSettings.lintelHeightInches;
                            if (lintelLevel > floor.ceilingLevelInches)
                              return null;
                            const ly = yAt(lintelLevel);
                            return (
                              <g key={`guide-lintel-${floor.code}`}>
                                <line
                                  x1={guideLeft}
                                  y1={ly}
                                  x2={guideRight}
                                  y2={ly}
                                  stroke="#7C3AED"
                                  strokeWidth="1"
                                  strokeDasharray="5 3"
                                  opacity="0.85"
                                />
                                <text
                                  x={buildingRight - 4}
                                  y={ly - 2.5}
                                  textAnchor="end"
                                  fill="#6D28D9"
                                  fontWeight={600}
                                  paintOrder="stroke"
                                  stroke="#FFFFFF"
                                  strokeWidth="3"
                                  strokeLinejoin="round"
                                >
                                  LINTEL{' '}
                                  {formatInches(
                                    datumSettings.lintelHeightInches
                                  )}{' '}
                                  ({floor.code})
                                </text>
                              </g>
                            );
                          })}
                      </>
                    );
                  })()}
                </g>
              )}

            {/* ================================================================
                GROUND LINE, PAVED APRON & DESATURATED ARCHITECTURAL GRASS TUFTS
                ================================================================ */}
            <g pointerEvents="none" data-reel-content="ground">
              <polygon
                points={`${groundLineLeft + 10},${groundY} ${groundLineRight - 10},${groundY} ${groundLineRight},${groundY + 12} ${groundLineLeft},${groundY + 12}`}
                fill={isClayMode ? '#F4F5F7' : '#DFDBD2'}
                stroke={finishTokens.inkDetail}
                strokeWidth="0.8"
              />
              <rect
                x={groundLineLeft + 10}
                y={groundY}
                width={Math.max(0, groundLineRight - groundLineLeft - 20)}
                height={4}
                fill={archSvgUrl(uid, 'arch-ao-top')}
                fillOpacity={0.42}
              />
              {Array.from({
                length: Math.max(
                  3,
                  Math.floor(
                    (groundLineRight - groundLineLeft) /
                      Math.max(24, 30 * pxPerInch)
                  )
                ),
              }).map((_, i) => {
                const step = Math.max(24, 30 * pxPerInch);
                const px = groundLineLeft + (i + 1) * step;
                return (
                  <line
                    key={'pave-' + i}
                    x1={px}
                    y1={groundY + 1}
                    x2={px + (px < buildingLeft + buildingW / 2 ? -3 : 3)}
                    y2={groundY + 12}
                    stroke={
                      isClayMode
                        ? 'rgba(90,98,110,0.22)'
                        : 'rgba(78,70,60,0.32)'
                    }
                    strokeWidth="0.7"
                  />
                );
              })}
              <line
                x1={groundLineLeft + 4}
                y1={groundY + 6}
                x2={groundLineRight - 4}
                y2={groundY + 6}
                stroke={
                  isClayMode ? 'rgba(90,98,110,0.16)' : 'rgba(78,70,60,0.20)'
                }
                strokeWidth="0.6"
              />
              <rect
                x={groundLineLeft}
                y={groundY + 12}
                width={groundLineRight - groundLineLeft}
                height={4.2}
                fill={isClayMode ? '#E2E5EA' : '#C8C3B8'}
                stroke={finishTokens.inkDetail}
                strokeWidth="0.75"
              />
              <line
                x1={groundLineLeft - 14}
                y1={groundY + 16.2}
                x2={groundLineRight + 14}
                y2={groundY + 16.2}
                stroke={finishTokens.inkProfile}
                strokeWidth="1.15"
              />

              {/* Architectural ground line */}
              <line
                x1={groundLineLeft}
                y1={groundY}
                x2={groundLineRight}
                y2={groundY}
                stroke={finishTokens.inkProfile}
                strokeWidth={isClayMode ? 1.8 : 2.35}
                strokeLinecap="square"
              />
              {finishTokens.boldGroundLine && (
                <rect x={groundLineLeft - 6} y={groundY + 16.2} width={groundLineRight - groundLineLeft + 12} height={5} fill={finishTokens.inkProfile} fillOpacity={0.85} />
              )}
              <ArchHumanScaleSilhouette
                x={buildingLeft + buildingW * 0.08}
                groundY={groundY}
                pxPerInch={pxPerInch}
                mode={activeFinish}
              />

              {/* Warm Marker drafting ticks (Gemini Part 2 foreground) */}
              <ArchEnvironmentForeground
                model={model}
                buildingLeft={buildingLeft}
                buildingRight={buildingRight}
                buildingW={buildingW}
                groundY={groundY}
                parapetTopY={parapetTopY}
                pxPerInch={pxPerInch}
                mode={activeFinish}
                showScene={effectiveShowScene}
                yAt={yAt}
              />

              {/* Warm 3000K fixture washes (Day/Golden/Dusk) */}
              {!isClayMode && (
                <g pointerEvents="none">
                  {visibleElements.map((el) => {
                    if (!isLightingFixtureKind(el.kind)) return null;
                    if (!elementDepthOn(depthOn, el.depthOverride)) return null;
                    return (
                      <ArchLightingWashOverlay
                        key={`wash-${el.id}`}
                        kind={el.kind}
                        x={xAt(el.xInches)}
                        y={yAt(el.yInches + el.heightInches)}
                        width={el.widthInches * pxPerInch}
                        height={el.heightInches * pxPerInch}
                        pxPerInch={pxPerInch}
                        mode={activeFinish}
                        lightingMode={activeSun.lightingMode}
                      />
                    );
                  })}
                </g>
              )}

              {/* Ground level architectural split-triangle datum symbol */}
              {showDimensions && (
                <g transform={`translate(${groundLineLeft + 10}, ${groundY})`}>
                  <polygon
                    points="0,0 -5.5,-9 0,-9"
                    fill={finishTokens.inkProfile}
                  />
                  <polygon
                    points="0,0 5.5,-9 0,-9"
                    fill="#FFFFFF"
                    stroke={finishTokens.inkProfile}
                    strokeWidth="0.95"
                  />
                  <line
                    x1="-5.5"
                    y1="-9"
                    x2="5.5"
                    y2="-9"
                    stroke={finishTokens.inkProfile}
                    strokeWidth="0.95"
                  />
                </g>
              )}
            </g>

            {/* CANVAS-ONLY COMPOUND-WALL ZONE STRIP */}
            {showCompoundZoneStrip && (
              <g
                pointerEvents="none"
                data-export-exclude="true"
                data-sheet-exclude="true"
              >
                {isDraggingCompoundElement && (
                  <g>
                    <rect
                      x={buildingLeft}
                      y={yAt(102)}
                      width={buildingW}
                      height={Math.max(12, groundY - yAt(102))}
                      fill="#F5EFE2"
                      fillOpacity={0.42}
                      stroke="#1D4ED8"
                      strokeWidth="1.2"
                      strokeDasharray="6 3"
                    />
                    <text
                      x={buildingLeft + buildingW / 2}
                      y={yAt(102) + 12}
                      textAnchor="middle"
                      fill="#1D4ED8"
                      fontFamily="IBM Plex Mono, monospace"
                      fontSize={9}
                      fontWeight={600}
                    >
                      {side === 'front'
                        ? 'FRONT'
                        : side === 'rear'
                          ? 'REAR'
                          : side.toUpperCase() + ' SIDE'}{' '}
                      COMPOUND PLANE · +0&apos;-0&quot; GL
                    </text>
                  </g>
                )}

                <rect
                  x={buildingLeft}
                  y={groundY + 2}
                  width={buildingW}
                  height={compoundStripH}
                  fill={isDraggingCompoundElement ? '#F5EFE2' : '#FFFBEB'}
                />
                <rect
                  x={buildingLeft}
                  y={groundY + 2}
                  width={buildingW}
                  height={compoundStripH}
                  fill={archSvgUrl(uid, 'cad-compound-zone-hatch')}
                />
                <rect
                  x={buildingLeft}
                  y={groundY + 2}
                  width={buildingW}
                  height={compoundStripH}
                  fill="none"
                  stroke={isDraggingCompoundElement ? '#1D4ED8' : '#D97706'}
                  strokeWidth="1.15"
                  strokeDasharray="5 3"
                />
                <text
                  x={buildingLeft + buildingW / 2}
                  y={groundY + 2 + compoundStripH / 2 + 3.2}
                  textAnchor="middle"
                  fill={isDraggingCompoundElement ? '#1D4ED8' : '#92400E'}
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize={isVeryCompact ? 8 : 9}
                  fontWeight={600}
                >
                  {buildingW < 180
                    ? 'COMPOUND ZONE · GL'
                    : 'COMPOUND ZONE · WALL / GATE / PILLARS AT +0\'-0" GL'}
                </text>
              </g>
            )}

            {/* ================================================================
                OPTIONAL REFERENCE-2 PRESENTATION CALLOUTS & TITLE BLOCK
                ================================================================ */}
            {!isClayMode && lightTokens.ambientOpacity > 0 && (
              <rect x={0} y={0} width={size.width} height={size.height} fill={lightTokens.ambientTint} fillOpacity={lightTokens.ambientOpacity} pointerEvents="none" />
            )}
            {(showCallouts || activeFinish === 'architectural-ink') && (
              <ArchitecturalDraftingOverlay model={model} toX={xAt} toY={yAt} plotLeftPx={buildingLeft} plotRightPx={buildingRight} topY={yAt(displayTopInches)} groundY={groundY} ink={finishTokens.inkProfile} gridLinesInches={gridLinesInches} datumXPx={datumX} />
            )}
            <InteractiveAnnotationsLayer
              model={model} xAt={xAt} yAt={yAt} groundY={groundY}
              pxPerInch={pxPerInch} effectiveZoom={effectiveZoom} topY={yAt(displayTopInches)}
              snapEnabled={snapEnabled} fixedSize={Boolean(fixedSize)}
              showGridBubbles={showCallouts || activeFinish === 'architectural-ink'}
              callouts={customCallouts} gridLinesInches={gridLinesInches}
              onBeginHistoryBatch={onBeginHistoryBatch}
              onUpdateCallout={onUpdateCallout} onDeleteCallout={onDeleteCallout}
              onUpdateGridLines={onUpdateGridLines}
            />
            {showCallouts && (
              <>
                <ArchCalloutLayer
                  callouts={presentationCallouts}
                  buildingLeft={buildingLeft}
                  buildingRight={buildingRight}
                  canvasWidth={size.width}
                  canvasHeight={size.height}
                  mode={activeFinish}
                  lightingMode={activeSun.lightingMode}
                />
                <ArchTitleBlock
                  width={size.width}
                  height={size.height}
                  projectName={projectTitle}
                  dateLabel={titleBlockDate}
                  authorName={authorName}
                  mode={activeFinish}
                />
              </>
            )}

            {/* ================================================================
                LEFT-SIDE ELEVATION LEVEL MARKERS (hidden when Presentation Callouts active)
                ================================================================ */}
            {showDimensions && !hideText && (
              <g
                fontFamily="IBM Plex Mono, monospace"
                fontSize={labelFontSize}
                pointerEvents="none"
              >
                <text
                  x={groundLineLeft - 6}
                  y={groundY + 3.5}
                  textAnchor="end"
                  fill={finishTokens.inkProfile}
                  fontWeight={600}
                >
                  +0&apos;-0&quot; GL
                </text>

                {model.plinthTopInches > 0 && (
                  <g>
                    <polyline
                      points={`${buildingLeft - 4},${plinthTopY} ${buildingLeft - 12},${plinthTopY} ${buildingLeft - 18},${plinthLabelY} ${buildingLeft - (isCompact ? 22 : 28)},${plinthLabelY}`}
                      fill="none"
                      stroke="#B3A48D"
                      strokeWidth="0.9"
                    />
                    <text
                      x={buildingLeft - (isCompact ? 26 : 33)}
                      y={plinthLabelY + 3.5}
                      textAnchor="end"
                      fill="#5C5245"
                    >
                      {formatDatumLevel(model.plinthTopInches)} PL
                    </text>
                  </g>
                )}

                {model.floors.map((floor) => {
                  const slabTopY = yAt(floor.slabTopInches);
                  const isTerrace = floor.isTopFloor;
                  const datumSuffix = isTerrace ? (isCompact ? '' : ' TR') : '';

                  return (
                    <g key={`datum-${floor.code}`}>
                      <line
                        x1={buildingLeft - 4}
                        y1={slabTopY}
                        x2={buildingLeft - (isCompact ? 16 : 24)}
                        y2={slabTopY}
                        stroke="#B3A48D"
                        strokeWidth="0.9"
                      />
                      <text
                        x={buildingLeft - (isCompact ? 20 : 29)}
                        y={slabTopY + 3.5}
                        textAnchor="end"
                        fill="#5C5245"
                      >
                        {formatDatumLevel(floor.slabTopInches)}
                        {datumSuffix}
                      </text>
                    </g>
                  );
                })}

                <polyline
                  points={`${buildingLeft - 4},${parapetTopY} ${buildingLeft - 12},${parapetTopY} ${buildingLeft - 18},${parapetLabelY} ${buildingLeft - (isCompact ? 22 : 28)},${parapetLabelY}`}
                  fill="none"
                  stroke="#1D4ED8"
                  strokeWidth="1"
                />
                <text
                  x={buildingLeft - (isCompact ? 26 : 33)}
                  y={parapetLabelY + 3.5}
                  textAnchor="end"
                  fill="#1D4ED8"
                  fontWeight={600}
                >
                  {formatDatumLevel(model.parapetTopInches)}
                </text>
              </g>
            )}

            {/* ================================================================
                RIGHT-SIDE INNER COMPONENT DIMENSION CHAIN
                ================================================================ */}
            {showInnerChain && !hideText && showDimensions && (
              <g
                fontFamily="IBM Plex Mono, monospace"
                fontSize={labelFontSize}
                pointerEvents="none"
              >
                <line
                  x1={innerDimX}
                  y1={parapetTopY - 4}
                  x2={innerDimX}
                  y2={groundY + 4}
                  stroke="#B3A48D"
                  strokeWidth="1"
                />

                {[
                  0,
                  ...(model.plinthTopInches > 0 ? [model.plinthTopInches] : []),
                  ...model.floors.map((f) => f.slabTopInches),
                  model.parapetTopInches,
                ].map((levelInches, idx) => {
                  const y = yAt(levelInches);
                  return (
                    <g key={`inner-tick-${idx}`}>
                      <line
                        x1={buildingRight + 6}
                        y1={y}
                        x2={innerDimX + 6}
                        y2={y}
                        stroke="#D9CEBB"
                        strokeWidth="0.85"
                      />
                      <ArchTick
                        x={innerDimX}
                        y={y}
                        size={3.8}
                        stroke="#857763"
                        strokeWidth={1.3}
                      />
                    </g>
                  );
                })}

                {model.plinthTopInches > 0 &&
                  (!plinthDimTight ? (
                    <g>
                      <rect
                        x={innerDimX - 18}
                        y={plinthDimMidY - 7}
                        width={36}
                        height={14}
                        fill={finishTokens.paperBg}
                      />
                      <text
                        x={innerDimX}
                        y={plinthDimMidY + 3.5}
                        textAnchor="middle"
                        fill="#5C5245"
                      >
                        {formatInches(model.plinthTopInches)}
                      </text>
                    </g>
                  ) : (
                    <g>
                      <line
                        x1={innerDimX + 3}
                        y1={plinthDimMidY}
                        x2={innerDimX + 10}
                        y2={plinthDimMidY}
                        stroke="#B3A48D"
                        strokeWidth="0.8"
                      />
                      <text
                        x={innerDimX + 13}
                        y={plinthDimMidY + 3.5}
                        textAnchor="start"
                        fill="#5C5245"
                        fontSize={9}
                      >
                        {formatInches(model.plinthTopInches)}
                      </text>
                    </g>
                  ))}

                {model.floors.map((floor) => {
                  const segBottom = yAt(floor.floorLevelInches);
                  const segTop = yAt(floor.slabTopInches);
                  const midY = (segBottom + segTop) / 2;
                  if ((segBottom - segTop) < 16) return null;

                  return (
                    <g key={`ff-dim-${floor.code}`}>
                      <rect
                        x={innerDimX - 20}
                        y={midY - 7.5}
                        width={40}
                        height={15}
                        fill={finishTokens.paperBg}
                      />
                      <text
                        x={innerDimX}
                        y={midY + 3.5}
                        textAnchor="middle"
                        fill="#453D33"
                      >
                        {formatInches(floor.floorToFloorInches)}
                      </text>
                    </g>
                  );
                })}

                {!parapetDimTight ? (
                  <g>
                    <rect
                      x={innerDimX - 18}
                      y={parapetDimMidY - 7}
                      width={36}
                      height={14}
                      fill={finishTokens.paperBg}
                    />
                    <text
                      x={innerDimX}
                      y={parapetDimMidY + 3.5}
                      textAnchor="middle"
                      fill="#5C5245"
                    >
                      {formatInches(model.parapetHeightInches)}
                    </text>
                  </g>
                ) : (
                  <g>
                    <line
                      x1={innerDimX + 3}
                      y1={parapetDimMidY}
                      x2={innerDimX + 10}
                      y2={parapetDimMidY}
                      stroke="#B3A48D"
                      strokeWidth="0.8"
                    />
                    <text
                      x={innerDimX + 13}
                      y={parapetDimMidY + 3.5}
                      textAnchor="start"
                      fill="#5C5245"
                      fontSize={9}
                    >
                      {formatInches(model.parapetHeightInches)}
                    </text>
                  </g>
                )}
              </g>
            )}

            {/* RIGHT-SIDE OUTER TOTAL HEIGHT DIMENSION LINE */}
            {!hideText && showDimensions && (
              <g pointerEvents="none">
                <line
                  x1={showInnerChain ? innerDimX + 10 : buildingRight + 6}
                  y1={parapetTopY}
                  x2={outerDimX + 8}
                  y2={parapetTopY}
                  stroke="#93C5FD"
                  strokeWidth="1"
                />
                <line
                  x1={showInnerChain ? innerDimX + 10 : buildingRight + 6}
                  y1={groundY}
                  x2={outerDimX + 8}
                  y2={groundY}
                  stroke="#93C5FD"
                  strokeWidth="1"
                />
                <line
                  x1={outerDimX}
                  y1={parapetTopY - 5}
                  x2={outerDimX}
                  y2={groundY + 5}
                  stroke="#1D4ED8"
                  strokeWidth="1.4"
                />
                <ArchTick
                  x={outerDimX}
                  y={parapetTopY}
                  size={4.8}
                  stroke="#1D4ED8"
                  strokeWidth={1.8}
                />
                <ArchTick
                  x={outerDimX}
                  y={groundY}
                  size={4.8}
                  stroke="#1D4ED8"
                  strokeWidth={1.8}
                />
                {(() => {
                  const midY = (parapetTopY + groundY) / 2;
                  const boxW = isVeryCompact ? 46 : 56;
                  return (
                    <g>
                      <rect
                        x={outerDimX - boxW / 2}
                        y={midY - 17}
                        width={boxW}
                        height={34}
                        fill={finishTokens.paperBg}
                      />
                      <text
                        x={outerDimX}
                        y={midY - 1}
                        textAnchor="middle"
                        fill="#1D4ED8"
                        fontFamily="IBM Plex Mono, monospace"
                        fontSize={primaryDimFontSize}
                        fontWeight={600}
                      >
                        {totalHeightLabel}
                      </text>
                      <text
                        x={outerDimX}
                        y={midY + 12}
                        textAnchor="middle"
                        fill="#857763"
                        fontFamily="Plus Jakarta Sans, sans-serif"
                        fontSize={9.5}
                        fontWeight={500}
                      >
                        Total
                      </text>
                    </g>
                  );
                })()}
              </g>
            )}

            {/* BOTTOM PLOT WIDTH DIMENSION LINE */}
            {!hideText && showDimensions && (
              <g pointerEvents="none">
                <line
                  x1={buildingLeft}
                  y1={
                    showCompoundZoneStrip
                      ? groundY + compoundStripH + 5
                      : groundY + 14
                  }
                  x2={buildingLeft}
                  y2={widthDimY + 8}
                  stroke="#B3A48D"
                  strokeWidth="1"
                />
                <line
                  x1={buildingRight}
                  y1={
                    showCompoundZoneStrip
                      ? groundY + compoundStripH + 5
                      : groundY + 14
                  }
                  x2={buildingRight}
                  y2={widthDimY + 8}
                  stroke="#B3A48D"
                  strokeWidth="1"
                />
                <line
                  x1={buildingLeft - 5}
                  y1={widthDimY}
                  x2={buildingRight + 5}
                  y2={widthDimY}
                  stroke="#2B2620"
                  strokeWidth="1.25"
                />
                <ArchTick
                  x={buildingLeft}
                  y={widthDimY}
                  size={4.5}
                  stroke="#2B2620"
                  strokeWidth={1.7}
                />
                <ArchTick
                  x={buildingRight}
                  y={widthDimY}
                  size={4.5}
                  stroke="#2B2620"
                  strokeWidth={1.7}
                />
                {(() => {
                  const midX = (buildingLeft + buildingRight) / 2;
                  const labelBoxW = Math.min(
                    Math.max(54, plotWidthLabel.length * 8.5),
                    buildingW - 14
                  );
                  const labelInsideLine = buildingW >= 68;
                  return (
                    <g>
                      {labelInsideLine && (
                        <rect
                          x={midX - labelBoxW / 2}
                          y={widthDimY - 9}
                          width={labelBoxW}
                          height={18}
                          fill={finishTokens.paperBg}
                        />
                      )}
                      <text
                        x={midX}
                        y={labelInsideLine ? widthDimY + 4 : widthDimY - 8}
                        textAnchor="middle"
                        fill={finishTokens.inkProfile}
                        fontFamily="IBM Plex Mono, monospace"
                        fontSize={primaryDimFontSize}
                        fontWeight={600}
                      >
                        {plotWidthLabel}
                      </text>
                      <text
                        x={midX}
                        y={widthDimY + 16}
                        textAnchor="middle"
                        fill="#857763"
                        fontFamily="Plus Jakarta Sans, sans-serif"
                        fontSize={10}
                        fontWeight={500}
                        paintOrder="stroke"
                        stroke="#FFFFFF"
                        strokeWidth={3.5}
                        strokeLinejoin="round"
                      >
                        Plot Width
                      </text>
                    </g>
                  );
                })()}
              </g>
            )}

            {/* Live move/resize CAD readout tag */}
            {liveBadge && (
              <g pointerEvents="none" data-export-exclude="true">
                {(() => {
                  const badgeW = Math.max(76, liveBadge.text.length * 6.4 + 14);
                  const bx = Math.max(
                    8,
                    Math.min(size.width - badgeW - 8, liveBadge.x - badgeW / 2)
                  );
                  const by = Math.max(10, liveBadge.y - 10);
                  return (
                    <>
                      <rect
                        x={bx}
                        y={by}
                        width={badgeW}
                        height={20}
                        rx={3}
                        fill="#201C17"
                      />
                      <text
                        x={bx + badgeW / 2}
                        y={by + 13.5}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontFamily="IBM Plex Mono, monospace"
                        fontSize={10}
                        fontWeight={500}
                      >
                        {liveBadge.text}
                      </text>
                    </>
                  );
                })()}
              </g>
            )}

            {/* Rayon-style snap alignment guides */}
            {(activeGuides.vertical !== null ||
              activeGuides.horizontal !== null) && (
              <g pointerEvents="none" data-export-exclude="true">
                {activeGuides.vertical !== null && (
                  <line
                    x1={xAt(activeGuides.vertical)}
                    y1={0}
                    x2={xAt(activeGuides.vertical)}
                    y2={size.height}
                    stroke="#F97316"
                    strokeWidth="1.2"
                    strokeDasharray="6 4"
                  />
                )}
                {activeGuides.horizontal !== null && (
                  <line
                    x1={0}
                    y1={yAt(activeGuides.horizontal)}
                    x2={size.width}
                    y2={yAt(activeGuides.horizontal)}
                    stroke="#F97316"
                    strokeWidth="1.2"
                    strokeDasharray="6 4"
                  />
                )}
              </g>
            )}

            {/* Measure tool overlay */}
            {measurePoints.length > 0 && (
              <g pointerEvents="none" data-export-exclude="true">
                {measurePoints.length === 2 && (
                  <>
                    <line
                      x1={xAt(measurePoints[0].x)}
                      y1={yAt(measurePoints[0].y)}
                      x2={xAt(measurePoints[1].x)}
                      y2={yAt(measurePoints[1].y)}
                      stroke="#1D4ED8"
                      strokeWidth="2"
                      strokeDasharray="8 4"
                    />
                    <rect
                      x={
                        (xAt(measurePoints[0].x) + xAt(measurePoints[1].x)) / 2 -
                        52
                      }
                      y={
                        (yAt(measurePoints[0].y) + yAt(measurePoints[1].y)) / 2 -
                        24
                      }
                      width={104}
                      height={20}
                      rx={3}
                      fill="#1D4ED8"
                    />
                    <text
                      x={
                        (xAt(measurePoints[0].x) + xAt(measurePoints[1].x)) / 2
                      }
                      y={
                        (yAt(measurePoints[0].y) + yAt(measurePoints[1].y)) / 2 -
                        10.5
                      }
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontFamily="IBM Plex Mono, monospace"
                      fontSize={10}
                      fontWeight={600}
                    >
                      {formatInches(
                        Math.round(
                          Math.hypot(
                            measurePoints[1].x - measurePoints[0].x,
                            measurePoints[1].y - measurePoints[0].y
                          )
                        )
                      )}
                    </text>
                  </>
                )}
                {measurePoints.map((pt, i) => (
                  <circle
                    key={`measure-pt-${i}`}
                    cx={xAt(pt.x)}
                    cy={yAt(pt.y)}
                    r={5}
                    fill="#1D4ED8"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                ))}
              </g>
            )}

            {/* BOTTOM SHEET FOOTER: GRAPHICAL SCALE BAR & DRAWING TITLE NOTE */}
            <g pointerEvents="none" data-sheet-exclude="true">
              <line
                x1={16}
                y1={size.height - 32}
                x2={size.width - 16}
                y2={size.height - 32}
                stroke={finishTokens.paperBorder}
                strokeWidth="1"
              />

              <g transform={`translate(18, ${size.height - 20})`}>
                <rect
                  x={0}
                  y={-3}
                  width={scaleBarPx / 2}
                  height={4}
                  fill={finishTokens.inkProfile}
                />
                <rect
                  x={scaleBarPx / 2}
                  y={-3}
                  width={scaleBarPx / 2}
                  height={4}
                  fill="#FFFFFF"
                  stroke={finishTokens.inkProfile}
                  strokeWidth="0.9"
                />
                <text
                  x={scaleBarPx + 8}
                  y={2}
                  fill="#857763"
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize={10}
                >
                  {scaleBarFeet}&apos;-0&quot;
                </text>
              </g>

              {(side === 'left' || side === 'right') && (
                <g>
                  <line
                    x1={side === 'left' ? buildingRight : buildingLeft}
                    y1={parapetTopY - 14}
                    x2={side === 'left' ? buildingRight : buildingLeft}
                    y2={groundY + 6}
                    stroke="#B91C1C"
                    strokeWidth={2}
                    strokeDasharray="7 4"
                  />
                  <text
                    x={side === 'left' ? buildingRight - 6 : buildingLeft + 6}
                    y={parapetTopY - 20}
                    textAnchor={side === 'left' ? 'end' : 'start'}
                    fill="#B91C1C"
                    fontFamily="IBM Plex Mono, monospace"
                    fontSize={11}
                    fontWeight={700}
                  >
                    FRONT CORNER
                  </text>
                  <text
                    x={side === 'left' ? buildingLeft + 6 : buildingRight - 6}
                    y={parapetTopY - 20}
                    textAnchor={side === 'left' ? 'start' : 'end'}
                    fill="#857763"
                    fontFamily="IBM Plex Mono, monospace"
                    fontSize={11}
                    fontWeight={600}
                  >
                    REAR
                  </text>
                </g>
              )}

              {side === 'rear' && (
                <g
                  fontFamily="IBM Plex Mono, monospace"
                  fontSize={11}
                  fontWeight={700}
                >
                  <line
                    x1={buildingLeft}
                    y1={parapetTopY - 14}
                    x2={buildingLeft}
                    y2={groundY + 6}
                    stroke="#B91C1C"
                    strokeWidth={2}
                    strokeDasharray="7 4"
                  />
                  <line
                    x1={buildingRight}
                    y1={parapetTopY - 14}
                    x2={buildingRight}
                    y2={groundY + 6}
                    stroke="#B91C1C"
                    strokeWidth={2}
                    strokeDasharray="7 4"
                  />
                  <text x={buildingLeft + 6} y={parapetTopY - 20} fill="#B91C1C">
                    RIGHT CORNER
                  </text>
                  <text
                    x={buildingRight - 6}
                    y={parapetTopY - 20}
                    textAnchor="end"
                    fill="#B91C1C"
                  >
                    LEFT CORNER
                  </text>
                </g>
              )}

              <text
                x={size.width - 18}
                y={size.height - 15}
                textAnchor="end"
                fill="#857763"
                fontFamily="IBM Plex Mono, monospace"
                fontSize={isVeryCompact ? 9.5 : 10.5}
              >
                {isVeryCompact
                  ? `${model.buildingCode} · ${plotWidthLabel} × ${totalHeightLabel}`
                  : `${sideLabel} · ${model.buildingCode} · ${plotWidthLabel} × ${totalHeightLabel} · ${finishTokens.label}`}
              </text>
            </g>
            {marquee && (
              <rect
                x={Math.min(marquee.x1, marquee.x2)}
                y={Math.min(marquee.y1, marquee.y2)}
                width={Math.abs(marquee.x2 - marquee.x1)}
                height={Math.abs(marquee.y2 - marquee.y1)}
                fill="#1D4ED8"
                fillOpacity={0.12}
                stroke="#1D4ED8"
                strokeWidth={1.25}
                strokeDasharray="5 3"
                pointerEvents="none"
                data-export-exclude="true"
              />
            )}
          </svg>
          </ArchSvgIdScope>

          {/* Inline label editor overlay on double-click */}
          {editingElement && (
            <div
              className="absolute z-20"
              style={{
                left: `${Math.max(
                  92,
                  Math.min(
                    zoomedW - 92,
                    xAt(
                      editingElement.xInches + editingElement.widthInches / 2
                    ) * effectiveZoom
                  )
                )}px`,
                top: `${Math.max(
                  24,
                  Math.min(
                    zoomedH - 54,
                    yAt(
                      editingElement.yInches + editingElement.heightInches / 2
                    ) * effectiveZoom
                  )
                )}px`,
                transform: 'translate(-50%, -50%)',
              }}
            >
              <input
                ref={labelInputRef}
                type="text"
                value={editingLabelValue}
                onChange={(e) => setEditingLabelValue(e.target.value)}
                onBlur={commitInlineLabel}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitInlineLabel();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    cancelInlineLabel();
                  }
                }}
                aria-label="Edit element label"
                placeholder="e.g. Bedroom window"
                className="w-44 h-8 px-2.5 rounded-md bg-white border border-[#1D4ED8] shadow-sm text-xs font-medium text-slate-900 text-center focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (fixedSize) {
    return (
      <div
        ref={containerRef}
        className="relative flex-1 w-full h-full bg-white overflow-hidden select-none"
        aria-label={`Front elevation drawing, ${model.buildingCode}, ${plotWidthLabel} wide by ${totalHeightLabel} high`}
      >
        {viewportContent}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative flex flex-col flex-1 w-full h-full min-h-0 bg-white border border-slate-200 rounded-lg overflow-hidden select-none touch-none overscroll-none"
      aria-label={`Front elevation drawing, ${model.buildingCode}, ${plotWidthLabel} wide by ${totalHeightLabel} high`}
    >
      {/* Top ruler bar */}
      <div
        className="flex shrink-0 border-b border-slate-200 bg-slate-50"
        style={{ height: RULER_TOP_H }}
        aria-hidden="true"
      >
        <div
          className="shrink-0 border-r border-slate-200 bg-slate-100/80 flex items-center justify-center font-mono text-[9px] font-medium text-slate-500"
          style={{ width: RULER_LEFT_W, height: RULER_TOP_H }}
          title="Ruler units: feet & inches"
        >
          ft
        </div>
        <div className="relative flex-1 h-full overflow-hidden">
          <svg
            width={size.width}
            height={RULER_TOP_H}
            className="block w-full h-full"
          >
            <rect
              x={Math.max(0, plotBandLeft)}
              y={0}
              width={Math.max(
                0,
                Math.min(size.width, plotBandRight) - Math.max(0, plotBandLeft)
              )}
              height={RULER_TOP_H}
              fill="#F5EFE2"
            />
            {topRulerTicks.map((tick) => {
              const tickH =
                tick.level === 'major'
                  ? 10
                  : tick.level === 'foot'
                    ? 7
                    : tick.level === 'half'
                      ? 5.5
                      : 3.5;
              const stroke =
                tick.inches === 0
                  ? '#1D4ED8'
                  : tick.level === 'major'
                    ? '#857763'
                    : tick.level === 'foot' || tick.level === 'half'
                      ? '#B3A48D'
                      : '#D9CEBB';
              return (
                <g key={`rt-${tick.inches}`}>
                  <line
                    x1={tick.pos}
                    y1={RULER_TOP_H - tickH}
                    x2={tick.pos}
                    y2={RULER_TOP_H}
                    stroke={stroke}
                    strokeWidth={tick.inches === 0 ? 1.25 : 0.9}
                  />
                  {tick.level === 'major' && (
                    <text
                      x={tick.pos + 2.5}
                      y={10.5}
                      fill={tick.inches === 0 ? '#1D4ED8' : '#5C5245'}
                      fontFamily="IBM Plex Mono, monospace"
                      fontSize={9}
                      fontWeight={tick.inches === 0 ? 600 : 400}
                    >
                      {Math.round(tick.inches / 12)}&apos;
                    </text>
                  )}
                </g>
              );
            })}
            <g ref={topCursorRef} style={{ display: 'none' }}>
              <line x1={0} y1={0} x2={0} y2={RULER_TOP_H} stroke="#1D4ED8" strokeWidth="1.2" />
              <polygon points={`0,${RULER_TOP_H} -3,${RULER_TOP_H - 5} 3,${RULER_TOP_H - 5}`} fill="#1D4ED8" />
            </g>
          </svg>
        </div>
      </div>

      {/* Main row: vertical left ruler + drawing viewport + floating toolbars */}
      <div className="flex flex-1 min-h-0">
        <div
          className="relative shrink-0 border-r border-slate-200 bg-slate-50 overflow-hidden"
          style={{ width: RULER_LEFT_W }}
          aria-hidden="true"
        >
          <svg
            width={RULER_LEFT_W}
            height={size.height}
            className="block w-full h-full"
          >
            <rect
              x={0}
              y={Math.max(0, heightBandTop)}
              width={RULER_LEFT_W}
              height={Math.max(
                0,
                Math.min(size.height, heightBandBottom) -
                  Math.max(0, heightBandTop)
              )}
              fill="#F5EFE2"
            />
            {leftRulerTicks.map((tick) => {
              const tickW =
                tick.level === 'major'
                  ? 10
                  : tick.level === 'foot'
                    ? 7
                    : tick.level === 'half'
                      ? 5.5
                      : 3.5;
              const stroke =
                tick.inches === 0
                  ? '#1D4ED8'
                  : tick.level === 'major'
                    ? '#857763'
                    : tick.level === 'foot' || tick.level === 'half'
                      ? '#B3A48D'
                      : '#D9CEBB';
              return (
                <g key={`rl-${tick.inches}`}>
                  <line
                    x1={RULER_LEFT_W - tickW}
                    y1={tick.pos}
                    x2={RULER_LEFT_W}
                    y2={tick.pos}
                    stroke={stroke}
                    strokeWidth={tick.inches === 0 ? 1.25 : 0.9}
                  />
                  {tick.level === 'major' && (
                    <text
                      x={10}
                      y={tick.pos - 2.5}
                      transform={`rotate(-90 10 ${tick.pos - 2.5})`}
                      fill={tick.inches === 0 ? '#1D4ED8' : '#5C5245'}
                      fontFamily="IBM Plex Mono, monospace"
                      fontSize={9}
                      fontWeight={tick.inches === 0 ? 600 : 400}
                    >
                      {Math.round(tick.inches / 12)}&apos;
                    </text>
                  )}
                </g>
              );
            })}
            <g ref={leftCursorRef} style={{ display: 'none' }}>
              <line x1={0} y1={0} x2={RULER_LEFT_W} y2={0} stroke="#1D4ED8" strokeWidth="1.2" />
              <polygon points={`${RULER_LEFT_W},0 ${RULER_LEFT_W - 5},-3 ${RULER_LEFT_W - 5},3`} fill="#1D4ED8" />
            </g>
          </svg>
        </div>

        {/* Drawing viewport with canvas-only overlays */}
        <div className="relative flex-1 min-w-0 min-h-0">
          {viewportContent}

          {/* Floating 2D Architectural Studio Finish Switcher (top-right, excluded from exports) */}
          {!renderFinish2D && (
            <div
              role="group"
              aria-label="2D architectural rendering finish"
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute top-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-0.5 p-1 max-w-[calc(100%-1.5rem)] overflow-x-auto bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-full shadow-sm"
            >
              {RENDER_FINISH_2D_MODES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectFinish(opt.id)}
                  aria-pressed={activeFinish === opt.id}
                  title={opt.label}
                  className={`h-7 px-2 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                    activeFinish === opt.id
                      ? 'bg-[#2B2722] text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              ))}
              <button
                type="button"
                onClick={toggleShowScene}
                aria-pressed={showScene}
                title="Toggle environment scene (palms, trees, watercolor wash)"
                className={`ml-0.5 h-7 px-2 rounded text-[11px] font-medium border transition-colors inline-flex items-center gap-1 ${
                  showScene
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Trees className="w-3 h-3" aria-hidden="true" />
                <span>Scene</span>
              </button>
              {!sunSettings && (
                <button
                  type="button"
                  onClick={() => setSunPopoverOpen((v) => !v)}
                  aria-pressed={sunPopoverOpen}
                  title="Sun angle, shadow reach & Day/Golden/Dusk lighting"
                  className={`ml-0.5 h-7 px-2 rounded text-[11px] font-medium border transition-colors inline-flex items-center gap-1 ${
                    sunPopoverOpen
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                  {lightTokens.label}
                </button>
              )}
              <button
                type="button"
                onClick={toggleDepth}
                aria-pressed={depthOn}
                data-depth-toggle
                title="Depth: On = 3D look in 2D (shadows, recess, gradients). Off = flat pure 2D elevation. Exports follow this switch."
                className={`ml-0.5 h-7 px-2 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
                  depthOn
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                    : 'bg-slate-900 border-slate-900 text-white'
                }`}
              >
                Depth: {depthOn ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={togglePremium}
                aria-pressed={premiumOn}
                data-premium-toggle
                title="Premium: On = premium look on ALL elements (layered recess, architrave, caps, sills, shadows, hardware). Off = old look. Exports follow this switch."
                className={`ml-0.5 h-7 px-2 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
                  premiumOn
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : 'bg-slate-900 border-slate-900 text-white'
                }`}
              >
                Premium: {premiumOn ? 'On' : 'Off'}
              </button>
              <label className="ml-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 whitespace-nowrap">
                Background
                <select
                  value={background2D}
                  data-background-select
                  aria-label="Background"
                  title="2D background behind the elevation (included in PNG/PDF exports)"
                  onChange={(e) => handleSelectBackground(e.target.value as Background2D)}
                  className="h-7 rounded border border-slate-200 bg-white px-1 text-[11px] font-medium text-slate-700"
                >
                  {BACKGROUND_2D_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </select>
              </label>
              {showPresentationCallouts === undefined && (
                <button
                  type="button"
                  onClick={() => setLocalCallouts((v) => !v)}
                  aria-pressed={showCallouts}
                  title="Toggle architectural material callout arrows & title block"
                  className={`ml-0.5 h-7 px-2 rounded text-[11px] font-medium border transition-colors ${
                    showCallouts
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  Labels
                </button>
              )}
            </div>
          )}

          {sunPopoverOpen && !sunSettings && !renderFinish2D && (
            <div
              role="group"
              aria-label="Sun and lighting controls"
              onPointerDown={(e) => e.stopPropagation()}
              data-testid="sun-lighting-controls"
              className="absolute top-12 left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-3 z-20 w-72 max-w-[calc(100vw-1.5rem)] max-h-[calc(100dvh-6rem)] overflow-y-auto p-2.5 rounded-lg bg-white/95 backdrop-blur-[2px] border border-slate-200 shadow-md text-[11px] text-slate-700 space-y-2.5"
            >
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded">
                {(
                  [
                    { id: 'day', label: 'Day' },
                    { id: 'golden-hour', label: 'Golden' },
                    { id: 'dusk', label: 'Dusk' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={activeSun.lightingMode === m.id}
                    onClick={() => updateSun({ lightingMode: m.id as LightingMode2D })}
                    className={`flex-1 h-7 rounded font-medium ${activeSun.lightingMode === m.id ? 'bg-[#2B2722] text-white' : 'text-slate-600 hover:text-slate-900'}`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="border-t border-slate-100 pt-2 space-y-2" data-testid="real-sun-controls">
                <label className="flex items-center justify-between gap-2 font-medium text-slate-800">
                  <span>Real sun (date, time &amp; facing)</span>
                  <input
                    type="checkbox"
                    checked={activeSun.realSunEnabled}
                    onChange={(e) => updateSun({ realSunEnabled: e.target.checked })}
                    className="accent-amber-600"
                    aria-label="Use real sun position"
                  />
                </label>
                {activeSun.realSunEnabled && (
                  <>
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="block">
                        <span className="text-slate-500">City</span>
                        <select
                          value={activeSun.cityId}
                          aria-label="City"
                          onChange={(e) => {
                            const city = SUN_CITIES.find((c) => c.id === e.target.value);
                            if (city) updateSun({ cityId: city.id, latitudeDeg: city.latitudeDeg, longitudeDeg: city.longitudeDeg });
                            else updateSun({ cityId: 'custom' });
                          }}
                          className="mt-0.5 w-full h-7 rounded border border-slate-200 bg-white px-1 text-[11px]"
                        >
                          {SUN_CITIES.map((c) => (
                            <option key={c.id} value={c.id}>{c.label}</option>
                          ))}
                          <option value="custom">Custom lat/long</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-slate-500">Date</span>
                        <input
                          type="date"
                          value={activeSun.dateISO}
                          aria-label="Date"
                          onChange={(e) => updateSun({ dateISO: e.target.value })}
                          className="mt-0.5 w-full h-7 rounded border border-slate-200 bg-white px-1 text-[11px]"
                        />
                      </label>
                      <label className="block">
                        <span className="text-slate-500">Latitude</span>
                        <input
                          type="number" step="0.0001" min={-66.5} max={66.5}
                          value={activeSun.latitudeDeg}
                          aria-label="Latitude"
                          onChange={(e) => updateSun({ cityId: 'custom', latitudeDeg: Number(e.target.value) })}
                          className="mt-0.5 w-full h-7 rounded border border-slate-200 bg-white px-1 font-mono text-[11px]"
                        />
                      </label>
                      <label className="block">
                        <span className="text-slate-500">Longitude</span>
                        <input
                          type="number" step="0.0001" min={-180} max={180}
                          value={activeSun.longitudeDeg}
                          aria-label="Longitude"
                          onChange={(e) => updateSun({ cityId: 'custom', longitudeDeg: Number(e.target.value) })}
                          className="mt-0.5 w-full h-7 rounded border border-slate-200 bg-white px-1 font-mono text-[11px]"
                        />
                      </label>
                    </div>
                    <div className="flex items-center gap-1" role="group" aria-label="Time of day">
                      {SUN_TIME_PRESETS.map((t) => (
                        <button
                          key={t.minutes}
                          type="button"
                          aria-pressed={activeSun.timeMinutes === t.minutes}
                          onClick={() => updateSun({ timeMinutes: t.minutes })}
                          className={`flex-1 h-7 rounded font-medium ${activeSun.timeMinutes === t.minutes ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-600 hover:text-slate-900'}`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <label className="block">
                      <span className="text-slate-500">Plot facing</span>
                      <select
                        value={activeSun.facingDeg}
                        aria-label="Plot facing"
                        onChange={(e) => updateSun({ facingDeg: Number(e.target.value) })}
                        className="mt-0.5 w-full h-7 rounded border border-slate-200 bg-white px-1 text-[11px]"
                      >
                        {FACING_OPTIONS.map((f) => (
                          <option key={f.deg} value={f.deg}>{f.label} facing</option>
                        ))}
                      </select>
                    </label>
                    {realSun && (
                      <p
                        className="rounded bg-amber-50 border border-amber-100 px-2 py-1.5 font-mono text-[10.5px] text-amber-900"
                        data-testid="real-sun-readout"
                        data-sun-azimuth={realSun.azimuthDeg.toFixed(1)}
                        data-sun-altitude={realSun.altitudeDeg.toFixed(1)}
                      >
                        Sun {compassLabel(realSun.azimuthDeg)} · az {Math.round(realSun.azimuthDeg)}° · alt {Math.round(realSun.altitudeDeg)}°
                        {realSun.facadeInShade
                          ? ' · facade in shade'
                          : ` · shadow ${shadowSide}`}
                      </p>
                    )}
                  </>
                )}
              </div>
              {!activeSun.realSunEnabled && (
                <label className="block">
                  <span className="flex justify-between"><span>Sun Angle</span><span className="font-mono">{activeSun.sunAngleDeg}°</span></span>
                  <input type="range" min={30} max={65} step={1} value={activeSun.sunAngleDeg} onChange={(e) => updateSun({ sunAngleDeg: Number(e.target.value) })} className="w-full accent-amber-600" aria-label="Sun angle" />
                </label>
              )}
              <label className="block">
                <span className="flex justify-between"><span>Shadow Reach</span><span className="font-mono">{activeSun.shadowIntensity.toFixed(2)}×</span></span>
                <input type="range" min={0.4} max={1.6} step={0.05} value={activeSun.shadowIntensity} onChange={(e) => updateSun({ shadowIntensity: Number(e.target.value) })} className="w-full accent-amber-600" aria-label="Shadow intensity" />
              </label>
            </div>
          )}

          {/* Compact zoom pill (coords live in status bar) */}
          <div role="group" aria-label="Canvas zoom controls" onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-2.5 right-3 z-20 inline-flex items-center bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-lg shadow-sm p-0.5 gap-0.5">
            <button type="button" {...zoomButtonProps(-1)} data-zoom-out="true" disabled={effectiveZoom <= MIN_ZOOM} title="Zoom out (25%)" aria-label="Zoom out" className="w-9 h-9 sm:w-7 sm:h-7 rounded-md inline-flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:text-slate-300 touch-none select-none"><Minus className="w-3.5 h-3.5" aria-hidden="true" /></button>
            <button type="button" onClick={handleZoomFit} title="Reset zoom to 100%" aria-label="Reset zoom to 100%" aria-live="polite" className="px-2 min-w-[44px] h-9 sm:h-7 rounded-md text-center font-mono tabular-nums text-[11px] font-medium text-slate-700 hover:bg-slate-100">{zoomPercent}%</button>
            <button type="button" {...zoomButtonProps(1)} data-zoom-in="true" disabled={effectiveZoom >= MAX_ZOOM} title="Zoom in (25%)" aria-label="Zoom in" className="w-9 h-9 sm:w-7 sm:h-7 rounded-md inline-flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:text-slate-300 touch-none select-none"><Plus className="w-3.5 h-3.5" aria-hidden="true" /></button>
            <div className="w-px h-4 bg-slate-200 mx-0.5" />
            <button type="button" onClick={handleZoomFit} title="Fit elevation to canvas" aria-label="Fit elevation to canvas" className="h-9 sm:h-7 px-2 rounded-md text-[11px] font-medium text-slate-600 hover:bg-slate-100">Fit</button>
            <input type="range" aria-label="Zoom level" min={MIN_ZOOM} max={MAX_ZOOM} step={0.05} value={effectiveZoom} onChange={(e) => applyZoom(Number(e.target.value))} onPointerDown={(e) => e.stopPropagation()} className="hidden md:block w-20 mx-1 accent-[#1D4ED8] touch-none" />
          </div>
        </div>
      </div>
    </div>
  );
});
