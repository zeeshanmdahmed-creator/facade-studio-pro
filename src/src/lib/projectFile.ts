import {
  DatumSettings,
  computeElevationModel,
  sanitizeDatumSettings,
} from './elevation';
import { createElementId } from './elements';
import {
  SheetExportOptions,
  SheetOptionSelection,
  SheetPaperSize,
} from './exportSheet';
import {
  ProjectInfo,
  sanitizeProjectInfo,
} from './projectInfo';
import {
  sanitizeVendorRecords,
  type VendorTextureRecord,
} from './vendorProject';
import {
  ElevationSlotState,
  OptionSlotId,
  sanitizeSlotState,
} from './storage';

export const PROJECT_FILE_FORMAT = 'facade-studio-project' as const;
export const PROJECT_FILE_VERSION = 1 as const;

export interface FacadeProjectFile {
  format: typeof PROJECT_FILE_FORMAT;
  version: typeof PROJECT_FILE_VERSION;
  savedAt: string;
  activeOption: OptionSlotId;
  snapEnabled: boolean;
  slots: Record<OptionSlotId, ElevationSlotState>;
  sheetOptions?: SheetExportOptions;
  datumSettings?: DatumSettings;
  compoundZoneEnabled?: boolean;
  projectInfo?: ProjectInfo;
  vendorTextures?: VendorTextureRecord[];
}

export interface ParsedProjectFile {
  activeOption: OptionSlotId;
  snapEnabled?: boolean;
  slots: Record<OptionSlotId, ElevationSlotState>;
  sheetOptions?: SheetExportOptions;
  datumSettings?: DatumSettings;
  compoundZoneEnabled?: boolean;
  savedAt?: string;
  projectInfo?: ProjectInfo;
  vendorTextures?: VendorTextureRecord[];
}

export type ParseProjectResult =
  | { ok: true; data: ParsedProjectFile }
  | { ok: false; error: string };

function cloneSlotState(slot: ElevationSlotState): ElevationSlotState {
  return {
    plotWidthFeet: slot.plotWidthFeet,
    sideWidthsFeet: { ...slot.sideWidthsFeet },
    activeSide: slot.activeSide,
    cornerSide: slot.cornerSide,
    sideConvention: slot.sideConvention,
    upperFloors: slot.upperFloors,
    buildingGeometry: slot.buildingGeometry,
    parapetStyle: slot.parapetStyle,
    parapetColors: { ...(slot.parapetColors ?? {}) },
    floorColors: { ...slot.floorColors },
    floorFinishes: { ...slot.floorFinishes },
    floorMaterials: { ...(slot.floorMaterials ?? {}) },
    elements: slot.elements.map((el) => ({ ...el })),
  };
}

function deduplicateElementIds(slot: ElevationSlotState): ElevationSlotState {
  const seen = new Set<string>();
  const elements = slot.elements.map((el) => {
    if (seen.has(el.id)) {
      const nextId = createElementId();
      seen.add(nextId);
      return { ...el, id: nextId };
    }
    seen.add(el.id);
    return el;
  });
  return { ...slot, elements };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function sanitizeSheetOptions(raw: unknown): SheetExportOptions | undefined {
  if (!isPlainObject(raw)) return undefined;

  const paperSize: SheetPaperSize = raw.paperSize === 'A3' ? 'A3' : 'A4';
  const optionSelection: SheetOptionSelection =
    raw.optionSelection === 'option-a' ||
    raw.optionSelection === 'option-b' ||
    raw.optionSelection === 'both'
      ? raw.optionSelection
      : 'both';

  return {
    paperSize,
    optionSelection,
    projectName: typeof raw.projectName === 'string' ? raw.projectName : '',
    clientName: typeof raw.clientName === 'string' ? raw.clientName : '',
    drawingTitle:
      typeof raw.drawingTitle === 'string' && raw.drawingTitle.trim() !== ''
        ? raw.drawingTitle
        : 'Front Elevation',
    showElementDimensions:
      typeof raw.showElementDimensions === 'boolean'
        ? raw.showElementDimensions
        : true,
  };
}

/**
 * Builds a complete, self-contained JSON payload representing the entire
 * Facade Studio project (both Option A and Option B slots, elements, finishes,
 * floors, plot settings, snap preference, and sheet title block settings).
 */
export function serializeProject(params: {
  activeOption: OptionSlotId;
  snapEnabled: boolean;
  slots: Record<OptionSlotId, ElevationSlotState>;
  sheetOptions?: SheetExportOptions;
  datumSettings?: DatumSettings;
  compoundZoneEnabled?: boolean;
  projectInfo?: ProjectInfo;
  vendorTextures?: VendorTextureRecord[];
}): FacadeProjectFile {
  return {
    format: PROJECT_FILE_FORMAT,
    version: PROJECT_FILE_VERSION,
    savedAt: new Date().toISOString(),
    activeOption: params.activeOption,
    snapEnabled: params.snapEnabled,
    slots: {
      A: cloneSlotState(params.slots.A),
      B: cloneSlotState(params.slots.B),
    },
    ...(params.sheetOptions ? { sheetOptions: { ...params.sheetOptions } } : {}),
    ...(params.datumSettings ? { datumSettings: { ...params.datumSettings } } : {}),
    ...(params.compoundZoneEnabled !== undefined
      ? { compoundZoneEnabled: params.compoundZoneEnabled }
      : {}),
    ...(params.projectInfo ? { projectInfo: { ...params.projectInfo } } : {}),
    ...(params.vendorTextures && params.vendorTextures.length > 0
      ? { vendorTextures: sanitizeVendorRecords(params.vendorTextures) }
      : {}),
  };
}

/**
 * Generates a clean default `.json` filename for saving the current project.
 */
export function buildProjectFilename(
  activeSlot: ElevationSlotState,
  projectName?: string
): string {
  const trimmedName = projectName?.trim() ?? '';
  if (trimmedName) {
    const slug = trimmedName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (slug) {
      return `${slug}-facade-project.json`;
    }
  }

  const model = computeElevationModel(
    activeSlot.plotWidthFeet,
    activeSlot.upperFloors
  );
  const widthSlug = String(model.plotWidthFeet).replace('.', '_');
  const codeSlug = model.buildingCode.toLowerCase().replace('+', '');
  return `facade-studio-${codeSlug}-${widthSlug}ft-project.json`;
}

/**
 * Downloads the serialized project as a pretty-printed `.json` file.
 */
export function downloadProjectJson(
  project: FacadeProjectFile,
  filename: string
): void {
  const jsonText = JSON.stringify(project, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.json') ? filename : `${filename}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

/**
 * Validates and sanitizes a Facade Studio `.json` project file before restoring
 * it into the workspace.
 */
export function parseProjectJson(rawText: string): ParseProjectResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'The selected file is not valid JSON.',
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      error: 'The selected file is not a valid Facade Studio project.',
    };
  }

  if (
    parsed.format !== undefined &&
    parsed.format !== PROJECT_FILE_FORMAT
  ) {
    return {
      ok: false,
      error:
        'Unrecognized project format. Please choose a .json file saved from Facade Studio.',
    };
  }

  if (!isPlainObject(parsed.slots)) {
    return {
      ok: false,
      error:
        'This file does not contain Option A / Option B elevation data from Facade Studio.',
    };
  }

  const rawSlots = parsed.slots;
  if (!isPlainObject(rawSlots.A) || !isPlainObject(rawSlots.B)) {
    return {
      ok: false,
      error:
        'Project file is missing Option A or Option B elevation data.',
    };
  }

  const hasValidSlotStructure = (slot: Record<string, unknown>) =>
    typeof slot.plotWidthFeet === 'number' &&
    typeof slot.upperFloors === 'number' &&
    Array.isArray(slot.elements);

  if (!hasValidSlotStructure(rawSlots.A) || !hasValidSlotStructure(rawSlots.B)) {
    return {
      ok: false,
      error:
        'Project file elevation data is incomplete or corrupted.',
    };
  }

  const slotA = deduplicateElementIds(sanitizeSlotState(rawSlots.A));
  const slotB = deduplicateElementIds(sanitizeSlotState(rawSlots.B));
  const activeOption: OptionSlotId = parsed.activeOption === 'B' ? 'B' : 'A';
  const snapEnabled =
    typeof parsed.snapEnabled === 'boolean' ? parsed.snapEnabled : undefined;
  const sheetOptions = sanitizeSheetOptions(parsed.sheetOptions);
  const datumSettings = isPlainObject(parsed.datumSettings)
    ? sanitizeDatumSettings(parsed.datumSettings)
    : undefined;
  const compoundZoneEnabled =
    typeof parsed.compoundZoneEnabled === 'boolean'
      ? parsed.compoundZoneEnabled
      : undefined;
  const projectInfo = isPlainObject(parsed.projectInfo)
    ? sanitizeProjectInfo(parsed.projectInfo)
    : undefined;
  const vendorTextures = sanitizeVendorRecords(parsed.vendorTextures);
  const savedAt =
    typeof parsed.savedAt === 'string' && !Number.isNaN(Date.parse(parsed.savedAt))
      ? parsed.savedAt
      : undefined;

  return {
    ok: true,
    data: {
      activeOption,
      ...(snapEnabled !== undefined ? { snapEnabled } : {}),
      slots: {
        A: slotA,
        B: slotB,
      },
      ...(sheetOptions ? { sheetOptions } : {}),
      ...(datumSettings ? { datumSettings } : {}),
      ...(compoundZoneEnabled !== undefined ? { compoundZoneEnabled } : {}),
      ...(projectInfo ? { projectInfo } : {}),
      ...(vendorTextures.length > 0 ? { vendorTextures } : {}),
      ...(savedAt ? { savedAt } : {}),
    },
  };
}
