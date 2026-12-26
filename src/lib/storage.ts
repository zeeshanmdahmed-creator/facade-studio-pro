import { ParapetColors, sanitizeParapetColors } from './parapetDesigns';
import {
  FloorMaterialAssignment,
  sanitizeFloorMaterials,
} from './materialLibrary';
import {
  DEFAULT_ELEMENT_COLOR,
  isValidMaterialSwatchId,
  parseStrictHex6,
} from './colors';
import {
  DEFAULT_PARAPET_STYLE,
  DEFAULT_PLOT_WIDTH_FT,
  DEFAULT_UPPER_FLOORS,
  DatumSettings,
  MAX_PLOT_WIDTH_FT,
  MAX_UPPER_FLOORS,
  MIN_PLOT_WIDTH_FT,
  MIN_UPPER_FLOORS,
  ParapetStyle,
  WallFinish,
  getDefaultDatumSettings,
  isValidParapetStyle,
  isValidWallFinish,
  sanitizeDatumSettings,
  BuildingGeometryConfig,
  getDefaultBuildingGeometry,
  sanitizeBuildingGeometry,
} from './elevation';
import {
  DEFAULT_BALCONY_FRAME_STYLE,
  DEFAULT_BALCONY_RAILING_STYLE,
  DEFAULT_WINDOW_BORDER_STYLE,
  ELEMENT_LIBRARY,
  ElementKind,
  FacadeElement,
  FacadeSide,
  clampDepthShadow,
  clampDivisions,
  clampRecessDepthInches,
  clampRevealDepthInches,
  getDefaultStyleForKind,
  isValidBalconyFrameStyle,
  isValidCurtainStyle,
  isValidBalconyRailingStyle,
  isValidStyleForKind,
  isValidWindowBorderStyle,
  supportsCurtainKind,
  supportsDivisionsKind,
  supportsRecessKind,
  supportsRevealKind,
} from './elements';

const STORAGE_KEY = 'facade-studio:elevation:v1';

const VALID_KINDS = new Set<string>(ELEMENT_LIBRARY.map((item) => item.kind));

export type OptionSlotId = 'A' | 'B';

export interface CustomCallout {
  id: string;
  side: FacadeSide;
  targetXInches: number;
  targetYInches: number;
  labelXInches: number;
  labelYInches: number;
  text: string;
}

export interface ElevationSlotState {
  /** Front elevation width (legacy field; sideWidthsFeet.front mirrors it). */
  plotWidthFeet: number;
  /** Editable width per side: Front | Left Side | Right Side. */
  sideWidthsFeet: Record<FacadeSide, number>;
  /** Side currently being designed in the 2D editor. */
  activeSide: FacadeSide;
  /** Side combined with Front in the 3D Corner view. */
  cornerSide: 'left' | 'right';
  /**
   * Side-elevation drawing convention. 'outside-v2': each side is drawn as
   * seen from outside — Left Side front corner at the RIGHT edge, Right
   * Side front corner at the LEFT edge — so 2D, Ortho and Corner all agree
   * and handles/hinges/slopes never mirror. Absent = legacy left-edge-front
   * left side, migrated on load.
   */
  sideConvention: 'outside-v2';
  upperFloors: number;
  buildingGeometry: BuildingGeometryConfig;
  parapetStyle: ParapetStyle;
  parapetColors?: ParapetColors;
  floorColors: Record<number, string>;
  floorFinishes: Record<number, WallFinish>;
  /** Stage 8 Material Library assignment per floor wall zone (optional: legacy saves). */
  floorMaterials?: Record<number, FloorMaterialAssignment>;
  elements: FacadeElement[];
  /** Phase 5: user-placed interactive dot-leader callouts (optional: legacy saves). */
  customCallouts?: CustomCallout[];
  /** Phase 5: editable vertical structural grid positions (inches from left) per side. */
  gridLinesInches?: Partial<Record<FacadeSide, number[]>>;
}

export interface SavedWorkspaceState {
  activeOption: OptionSlotId;
  slots: Record<OptionSlotId, ElevationSlotState>;
  snapEnabled: boolean;
  datumSettings: DatumSettings;
  compoundZoneEnabled: boolean;
}

export function defaultSideWidthFeet(frontFeet: number): number {
  // Matches the historic fake 3D depth so old projects look unchanged.
  return Math.round(Math.min(35, Math.max(15, frontFeet * 0.8)) * 2) / 2;
}

export function getDefaultSlotState(): ElevationSlotState {
  return {
    plotWidthFeet: DEFAULT_PLOT_WIDTH_FT,
    sideWidthsFeet: {
      front: DEFAULT_PLOT_WIDTH_FT,
      left: defaultSideWidthFeet(DEFAULT_PLOT_WIDTH_FT),
      right: defaultSideWidthFeet(DEFAULT_PLOT_WIDTH_FT),
      rear: DEFAULT_PLOT_WIDTH_FT,
    },
    activeSide: 'front',
    cornerSide: 'left',
    sideConvention: 'outside-v2',
    upperFloors: DEFAULT_UPPER_FLOORS,
    buildingGeometry: getDefaultBuildingGeometry(),
    parapetStyle: DEFAULT_PARAPET_STYLE,
    parapetColors: {},
    floorColors: {},
    floorFinishes: {},
    floorMaterials: {},
    elements: [],
  };
}

export function getDefaultWorkspaceState(): SavedWorkspaceState {
  return {
    activeOption: 'A',
    slots: {
      A: getDefaultSlotState(),
      B: getDefaultSlotState(),
    },
    snapEnabled: true,
    datumSettings: getDefaultDatumSettings(),
    compoundZoneEnabled: false,
  };
}

function sanitizeElement(raw: unknown): FacadeElement | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.id !== 'string' || obj.id.trim() === '') return null;
  if (typeof obj.kind !== 'string' || !VALID_KINDS.has(obj.kind)) return null;
  if (typeof obj.label !== 'string') return null;

  const kind = obj.kind as ElementKind;
  const xInches = Number(obj.xInches);
  const yInches = Number(obj.yInches);
  const widthInches = Number(obj.widthInches);
  const heightInches = Number(obj.heightInches);

  if (
    !Number.isFinite(xInches) ||
    !Number.isFinite(yInches) ||
    !Number.isFinite(widthInches) ||
    !Number.isFinite(heightInches) ||
    widthInches <= 0 ||
    heightInches <= 0
  ) {
    return null;
  }

  const parsedColor =
    typeof obj.color === 'string' ? parseStrictHex6(obj.color) : null;

  const style = isValidStyleForKind(kind, obj.style)
    ? obj.style
    : getDefaultStyleForKind(kind);

  const windowBorder =
    kind === 'window'
      ? {
          borderStyle: isValidWindowBorderStyle(obj.borderStyle)
            ? obj.borderStyle
            : DEFAULT_WINDOW_BORDER_STYLE,
        }
      : {};

  const balconyStyles =
    kind === 'balcony'
      ? {
          railingStyle: isValidBalconyRailingStyle(obj.railingStyle)
            ? obj.railingStyle
            : DEFAULT_BALCONY_RAILING_STYLE,
          frameStyle: isValidBalconyFrameStyle(obj.frameStyle)
            ? obj.frameStyle
            : DEFAULT_BALCONY_FRAME_STYLE,
        }
      : {};

  const depthNum =
    obj.depthShadow !== undefined ? Number(obj.depthShadow) : Number.NaN;
  const depthShadow =
    Number.isFinite(depthNum) && clampDepthShadow(depthNum) > 0
      ? clampDepthShadow(depthNum)
      : undefined;

  const projNum = obj.projectionInches !== undefined ? Number(obj.projectionInches) : Number.NaN;
  const projectionInches = Number.isFinite(projNum) ? Math.min(144, Math.max(0, projNum)) : undefined;
  const divNum =
    obj.divisions !== undefined ? Number(obj.divisions) : Number.NaN;
  const divisions = Number.isFinite(divNum) ? clampDivisions(divNum) : undefined;

  const curtainStyle =
    supportsCurtainKind(kind) && isValidCurtainStyle(obj.curtainStyle)
      ? obj.curtainStyle
      : undefined;
  const revealNum =
    supportsRevealKind(kind) && obj.revealDepthInches !== undefined
      ? Number(obj.revealDepthInches)
      : Number.NaN;
  const revealDepthInches = Number.isFinite(revealNum)
    ? clampRevealDepthInches(revealNum)
    : undefined;
  const recessNum =
    obj.recessDepthInches !== undefined
      ? Number(obj.recessDepthInches) : Number.NaN;
  const recessDepthInches = Number.isFinite(recessNum)
    ? clampRecessDepthInches(recessNum) : undefined;

  const materialFinish = isValidMaterialSwatchId(obj.materialFinish)
    ? obj.materialFinish
    : undefined;

  const side: FacadeSide =
    obj.side === 'left' || obj.side === 'right' || obj.side === 'rear' ? obj.side : 'front';
  const sharedCornerId =
    typeof obj.sharedCornerId === 'string' && obj.sharedCornerId.trim() !== ''
      ? obj.sharedCornerId
      : undefined;
  const groupId =
    typeof obj.groupId === 'string' && obj.groupId.trim() !== ''
      ? obj.groupId
      : undefined;

  const dynamicParams: Record<string, number> = {};
  if (obj.dynamicParams && typeof obj.dynamicParams === 'object') {
    for (const [key, val] of Object.entries(obj.dynamicParams as Record<string, unknown>)) {
      const num = Number(val);
      if (/^[a-zA-Z][a-zA-Z0-9_-]{0,31}$/.test(key) && Number.isFinite(num)) {
        dynamicParams[key] = Math.min(1000, Math.max(0, num));
      }
    }
  }
  const dynamicArrayNum = Number(obj.dynamicArray);
  const dynamicFields = {
    ...(Object.keys(dynamicParams).length ? { dynamicParams } : {}),
    ...(typeof obj.dynamicState === 'string' && obj.dynamicState.trim()
      ? { dynamicState: obj.dynamicState.slice(0, 40) } : {}),
    ...(Number.isFinite(dynamicArrayNum) && dynamicArrayNum > 1
      ? { dynamicArray: Math.min(6, Math.max(1, Math.round(dynamicArrayNum))) } : {}),
    ...(obj.depthOverride === 'on' || obj.depthOverride === 'off'
      ? { depthOverride: obj.depthOverride as 'on' | 'off' } : {}),
  };

  return {
    id: obj.id,
    side,
    ...(sharedCornerId ? { sharedCornerId } : {}),
    ...(groupId ? { groupId } : {}),
    kind,
    ...(style ? { style } : {}),
    ...windowBorder,
    ...balconyStyles,
    label: obj.label,
    isCustomLabel: Boolean(obj.isCustomLabel),
    color: parsedColor ?? DEFAULT_ELEMENT_COLOR,
    ...(typeof obj.secondaryColor === 'string' && parseStrictHex6(obj.secondaryColor)
      ? { secondaryColor: parseStrictHex6(obj.secondaryColor) as string }
      : {}),
    ...(typeof obj.accentColor === 'string' && parseStrictHex6(obj.accentColor)
      ? { accentColor: parseStrictHex6(obj.accentColor) as string }
      : {}),
    ...(materialFinish ? { materialFinish } : {}),
    ...(obj.mirrored === true ? { mirrored: true } : {}),
    ...(obj.flippedVertical === true ? { flippedVertical: true } : {}),
    ...(depthShadow !== undefined ? { depthShadow } : {}),
    ...(projectionInches !== undefined ? { projectionInches } : {}),
    ...(divisions !== undefined ? { divisions } : {}),
    ...(curtainStyle !== undefined ? { curtainStyle } : {}),
    ...(revealDepthInches !== undefined ? { revealDepthInches } : {}),
    ...(recessDepthInches !== undefined ? { recessDepthInches } : {}),
    ...dynamicFields,
    xInches,
    yInches,
    widthInches,
    heightInches,
  };
}


function sanitizeCustomCallouts(raw: unknown): CustomCallout[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomCallout[] = [];
  for (const item of raw.slice(0, 60)) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const nums = [o.targetXInches, o.targetYInches, o.labelXInches, o.labelYInches].map(Number);
    if (typeof o.id !== 'string' || !o.id.trim() || typeof o.text !== 'string' || !o.text.trim()) continue;
    if (!nums.every(Number.isFinite)) continue;
    out.push({
      id: o.id,
      side: o.side === 'left' || o.side === 'right' || o.side === 'rear' ? o.side : 'front',
      targetXInches: Math.round(nums[0]), targetYInches: Math.round(nums[1]),
      labelXInches: Math.round(nums[2]), labelYInches: Math.round(nums[3]),
      text: o.text.slice(0, 80),
    });
  }
  return out;
}

function sanitizeGridLines(raw: unknown): Partial<Record<FacadeSide, number[]>> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Partial<Record<FacadeSide, number[]>> = {};
  for (const side of ['front', 'left', 'right', 'rear'] as FacadeSide[]) {
    const v = (raw as Record<string, unknown>)[side];
    if (Array.isArray(v)) {
      const lines = v.map(Number).filter(Number.isFinite).slice(0, 8).map((n) => Math.round(n));
      if (lines.length >= 2) out[side] = lines;
    }
  }
  return Object.keys(out).length ? out : undefined;
}

export function sanitizeSlotState(raw: unknown): ElevationSlotState {
  const defaults = getDefaultSlotState();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;

  const widthNum = Number(obj.plotWidthFeet);
  const plotWidthFeet =
    Number.isFinite(widthNum) &&
    widthNum >= MIN_PLOT_WIDTH_FT &&
    widthNum <= MAX_PLOT_WIDTH_FT
      ? widthNum
      : defaults.plotWidthFeet;

  const floorsNum = Number(obj.upperFloors);
  const upperFloors = Number.isFinite(floorsNum)
    ? Math.min(
        MAX_UPPER_FLOORS,
        Math.max(MIN_UPPER_FLOORS, Math.round(floorsNum))
      )
    : defaults.upperFloors;

  const floorColors: Record<number, string> = {};
  if (obj.floorColors && typeof obj.floorColors === 'object') {
    for (const [key, val] of Object.entries(
      obj.floorColors as Record<string, unknown>
    )) {
      const idx = Number.parseInt(key, 10);
      if (!Number.isNaN(idx) && idx >= 0 && typeof val === 'string') {
        const exactHex = parseStrictHex6(val);
        if (exactHex) {
          floorColors[idx] = exactHex;
        }
      }
    }
  }

  const floorFinishes: Record<number, WallFinish> = {};
  if (obj.floorFinishes && typeof obj.floorFinishes === 'object') {
    for (const [key, val] of Object.entries(
      obj.floorFinishes as Record<string, unknown>
    )) {
      const idx = Number.parseInt(key, 10);
      if (!Number.isNaN(idx) && idx >= 0 && isValidWallFinish(val)) {
        floorFinishes[idx] = val;
      }
    }
  }

  const floorMaterials = sanitizeFloorMaterials(obj.floorMaterials);

  const LEGACY_PARAPET_KINDS: readonly ParapetStyle[] = [
    'ms-louvered-parapet',
    'terrace-parapet-coping',
    'parapet-with-cutout',
    'roof-railing-parapet',
  ];
  let migratedParapetStyle: ParapetStyle | null = null;
  if (Array.isArray(obj.elements)) {
    for (const item of obj.elements) {
      if (
        item &&
        typeof item === 'object' &&
        typeof (item as Record<string, unknown>).kind === 'string'
      ) {
        const k = (item as Record<string, unknown>).kind as ParapetStyle;
        if (LEGACY_PARAPET_KINDS.includes(k)) {
          migratedParapetStyle = k;
          break;
        }
      }
    }
  }

  const elements: FacadeElement[] = Array.isArray(obj.elements)
    ? obj.elements
        .map(sanitizeElement)
        .filter((item): item is FacadeElement => item !== null)
    : [];

  const parsedParapetStyle = isValidParapetStyle(obj.parapetStyle)
    ? obj.parapetStyle
    : defaults.parapetStyle;
  const parapetStyle =
    parsedParapetStyle === DEFAULT_PARAPET_STYLE && migratedParapetStyle
      ? migratedParapetStyle
      : parsedParapetStyle;

  const rawSideWidths =
    obj.sideWidthsFeet && typeof obj.sideWidthsFeet === 'object'
      ? (obj.sideWidthsFeet as Record<string, unknown>)
      : {};
  const sideWidth = (key: FacadeSide, fallback: number): number => {
    const n = Number(rawSideWidths[key]);
    return Number.isFinite(n) && n >= MIN_PLOT_WIDTH_FT && n <= MAX_PLOT_WIDTH_FT
      ? n
      : fallback;
  };
  const rawLeftWidth = sideWidth('left', defaultSideWidthFeet(plotWidthFeet));
  const rawRightWidth = sideWidth('right', defaultSideWidthFeet(plotWidthFeet));
  // Left and Right widths are the same physical building depth. Sync them
  // (max wins); left elements shift so their front corner (right edge in
  // outside-v2, left edge in legacy) stays anchored at the front wall.
  const depthFeet = Math.max(rawLeftWidth, rawRightWidth);
  const sideWidthsFeet: Record<FacadeSide, number> = {
    front: plotWidthFeet,
    left: depthFeet,
    right: depthFeet,
    rear: plotWidthFeet,
  };
  const legacyLeft = obj.sideConvention !== 'outside-v2';
  const migratedElements = elements.map((el) => {
    if (el.side !== 'left') return el;
    if (legacyLeft) {
      // Legacy: x measured from front corner. Outside-v2: x from rear.
      // Mirror position + internal handedness so the 3D corner position is
      // unchanged while the 2D drawing now matches the outside view.
      return {
        ...el,
        xInches: depthFeet * 12 - el.xInches - el.widthInches,
        mirrored: el.mirrored ? undefined : true,
      };
    }
    const shift = (depthFeet - rawLeftWidth) * 12;
    return shift === 0 ? el : { ...el, xInches: el.xInches + shift };
  });
  const activeSide: FacadeSide =
    obj.activeSide === 'left' || obj.activeSide === 'right' || obj.activeSide === 'rear'
      ? obj.activeSide
      : 'front';
  const cornerSide: 'left' | 'right' =
    obj.cornerSide === 'right' ? 'right' : 'left';

  return {
    plotWidthFeet,
    sideWidthsFeet,
    activeSide,
    cornerSide,
    sideConvention: 'outside-v2',
    upperFloors,
    buildingGeometry: sanitizeBuildingGeometry(obj.buildingGeometry),
    parapetStyle,
    parapetColors: sanitizeParapetColors(obj.parapetColors),
    floorColors,
    floorFinishes,
    floorMaterials,
    elements: migratedElements,
    customCallouts: sanitizeCustomCallouts(obj.customCallouts),
    gridLinesInches: sanitizeGridLines(obj.gridLinesInches),
  };
}

/**
 * Loads the last auto-saved workspace (Opt A & Opt B slots) from browser localStorage.
 * Migrates legacy single-elevation saves cleanly into Opt A.
 */
export function loadSavedWorkspace(): SavedWorkspaceState {
  const defaults = getDefaultWorkspaceState();
  if (typeof window === 'undefined') return defaults;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;

    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return defaults;

    const snapEnabled =
      typeof parsed.snapEnabled === 'boolean'
        ? parsed.snapEnabled
        : defaults.snapEnabled;
    const datumSettings = sanitizeDatumSettings(parsed.datumSettings);
    const compoundZoneEnabled =
      typeof parsed.compoundZoneEnabled === 'boolean'
        ? parsed.compoundZoneEnabled
        : defaults.compoundZoneEnabled;

    // Multi-option format (Opt A and Opt B)
    if (parsed.slots && typeof parsed.slots === 'object') {
      const rawSlots = parsed.slots as Record<string, unknown>;
      const activeOption: OptionSlotId = parsed.activeOption === 'B' ? 'B' : 'A';
      return {
        activeOption,
        slots: {
          A: sanitizeSlotState(rawSlots.A),
          B: sanitizeSlotState(rawSlots.B),
        },
        snapEnabled,
        datumSettings,
        compoundZoneEnabled,
      };
    }

    // Backward-compatible migration from legacy single-elevation format into Opt A
    return {
      activeOption: 'A',
      slots: {
        A: sanitizeSlotState(parsed),
        B: getDefaultSlotState(),
      },
      snapEnabled,
      datumSettings,
      compoundZoneEnabled,
    };
  } catch {
    return defaults;
  }
}

/**
 * Persists both option slots and workspace preferences to browser localStorage.
 */
export function saveWorkspace(state: SavedWorkspaceState): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    // Quota / private-mode failure: report it so the UI never claims
    // "Autosaved" for a save that did not happen (C3).
    return false;
  }
}
