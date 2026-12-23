import {
  Box,
  Calculator,
  Check,
  ClipboardList,
  Copy,
  Download,
  Fence,
  FilePlus2,
  FileText,
  FolderOpen,
  Grid2X2,
  Grid3X3,
  ImagePlus,
  MoreHorizontal,
  Palette,
  Presentation,
  Redo2,
  Ruler,
  Save,
  Undo2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import React, {
  ChangeEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { BoqModal } from './components/BoqModal';
import { ClientPresentationModal } from './components/ClientPresentationModal';
import { ClientMoneyPackModal } from './components/ClientMoneyPackModal';
import { ColourSchemeModal } from './components/ColourSchemeModal';
import { EstimateModal } from './components/EstimateModal';
import { ConfirmModal } from './components/ConfirmModal';
import { ControlPanel } from './components/ControlPanel';
import { A3PrintSheet } from './components/A3PrintSheet';
// Phone speed: the Three.js 3D view (and detailing composer that embeds
// it) load lazily — 2D design opens without the 3D bundle.
const ThreeDPreview = React.lazy(() =>
  import('./components/ThreeDPreview').then((m) => ({ default: m.ThreeDPreview }))
);
const DetailingSheetComposer = React.lazy(() =>
  import('./components/DetailingSheetComposer').then((m) => ({
    default: m.DetailingSheetComposer,
  }))
);
import { ZeeshanWordmark } from './components/ZeeshanWordmark';
import {
  ElevationCanvas,
  ElevationCanvasHandle,
} from './components/ElevationCanvas';
import { ElementThumbnail } from './components/ElementDrawing';
import { InspectorPanel, MultiInspectorPanel } from './components/InspectorPanel';
import { LayerId, getElementLayer, isLayerLocked } from './lib/layers';
import { ReferenceImagePanel } from './components/ReferenceImagePanel';
import { SheetExportModal } from './components/SheetExportModal';
import { FourSideSheetModal } from './components/FourSideSheetModal';
import {
  DatumSettings,
  ElevationModel,
  MAX_UPPER_FLOORS,
  MIN_UPPER_FLOORS,
  PLINTH_INCHES,
  ParapetStyle,
  WallFinish,
  computeElevationModel,
  findElementFloor,
  formatFeetToFeetInches,
  formatInches,
  getDefaultDatumSettings,
} from './lib/elevation';
import {
  ElementKind,
  FacadeElement,
  FacadeSide,
  clampElementPosition,
  computeDropPlacement,
  computeQuickPlacement,
  createElementId,
  getElementDefinition,
  getMaxElevationTopInches,
  isCompoundElementKind,
  isRoofElementKind,
} from './lib/elements';
import { exportElevationToDxf } from './lib/exportDxf';
import { elevationSvgToObjectUrl, exportElevationSvgToPng } from './lib/exportPng';
import {
  SheetExportOptions,
  SheetOptionInput,
  computeSheetExportSpec,
  exportPresentationSheetPng,
} from './lib/exportSheet';
import { exportElevationSvgToFile } from './lib/exportSvg';
import {
  PresetId,
  STARTER_PRESETS,
  buildStarterPreset,
} from './lib/presets';
import {
  ParsedProjectFile,
  buildProjectFilename,
  downloadProjectJson,
  parseProjectJson,
  serializeProject,
} from './lib/projectFile';
import { vendorDbAll, vendorDbReplaceAll } from './lib/vendorProject';
import { ColourScheme } from './lib/colorScheme';
import {
  ProjectInfo,
  loadProjectInfo,
  saveProjectInfo,
} from './lib/projectInfo';
import {
  Snapshot,
  UserPreset,
  deleteSnapshot,
  deleteUserPreset,
  loadSnapshots,
  loadUserPresets,
  saveSnapshot,
  saveUserPreset,
} from './lib/customSaves';
import {
  ElevationSlotState,
  OptionSlotId,
  getDefaultSlotState,
  loadSavedWorkspace,
  saveWorkspace,
} from './lib/storage';

interface LibraryDragState {
  kind: ElementKind;
  pointerId: number;
  startX: number;
  startY: number;
  clientX: number;
  clientY: number;
  isDragging: boolean;
  preview: Omit<FacadeElement, 'id'> | null;
}

interface SlotHistory {
  past: ElevationSlotState[];
  future: ElevationSlotState[];
}

interface WorkspaceState {
  activeOption: OptionSlotId;
  slots: Record<OptionSlotId, ElevationSlotState>;
  history: Record<OptionSlotId, SlotHistory>;
}

const OPTION_SLOTS: readonly OptionSlotId[] = ['A', 'B'] as const;
const MAX_HISTORY_STEPS = 80;
const COALESCE_WINDOW_MS = 250;

function areSlotsEqual(a: ElevationSlotState, b: ElevationSlotState): boolean {
  if (
    a.plotWidthFeet !== b.plotWidthFeet ||
    a.activeSide !== b.activeSide ||
    a.cornerSide !== b.cornerSide ||
    a.sideWidthsFeet.front !== b.sideWidthsFeet.front ||
    a.sideWidthsFeet.left !== b.sideWidthsFeet.left ||
    a.sideWidthsFeet.right !== b.sideWidthsFeet.right ||
    a.sideWidthsFeet.rear !== b.sideWidthsFeet.rear ||
    a.upperFloors !== b.upperFloors ||
    a.parapetStyle !== b.parapetStyle ||
    a.elements.length !== b.elements.length
  ) {
    return false;
  }

  const aColorKeys = Object.keys(a.floorColors);
  const bColorKeys = Object.keys(b.floorColors);
  if (aColorKeys.length !== bColorKeys.length) return false;
  for (const key of aColorKeys) {
    const idx = Number(key);
    if (a.floorColors[idx] !== b.floorColors[idx]) return false;
  }

  const aFinishKeys = Object.keys(a.floorFinishes);
  const bFinishKeys = Object.keys(b.floorFinishes);
  if (aFinishKeys.length !== bFinishKeys.length) return false;
  for (const key of aFinishKeys) {
    const idx = Number(key);
    if (a.floorFinishes[idx] !== b.floorFinishes[idx]) return false;
  }

  for (let i = 0; i < a.elements.length; i++) {
    const ea = a.elements[i];
    const eb = b.elements[i];
    if (
      ea.id !== eb.id ||
      (ea.side ?? 'front') !== (eb.side ?? 'front') ||
      (ea.sharedCornerId ?? '') !== (eb.sharedCornerId ?? '') ||
      ea.kind !== eb.kind ||
      ea.style !== eb.style ||
      ea.borderStyle !== eb.borderStyle ||
      ea.railingStyle !== eb.railingStyle ||
      ea.frameStyle !== eb.frameStyle ||
      ea.label !== eb.label ||
      ea.isCustomLabel !== eb.isCustomLabel ||
      ea.color !== eb.color ||
      (ea.materialFinish ?? '') !== (eb.materialFinish ?? '') ||
      Boolean(ea.mirrored) !== Boolean(eb.mirrored) ||
      (ea.depthShadow ?? 0) !== (eb.depthShadow ?? 0) ||
      (ea.projectionInches ?? -1) !== (eb.projectionInches ?? -1) ||
      (ea.divisions ?? 0) !== (eb.divisions ?? 0) ||
      ea.xInches !== eb.xInches ||
      ea.yInches !== eb.yInches ||
      ea.widthInches !== eb.widthInches ||
      ea.heightInches !== eb.heightInches
    ) {
      return false;
    }
  }

  return true;
}

function elementsOverlap(a: FacadeElement, b: FacadeElement): boolean {
  return (
    a.xInches < b.xInches + b.widthInches &&
    a.xInches + a.widthInches > b.xInches &&
    a.yInches < b.yInches + b.heightInches &&
    a.yInches + a.heightInches > b.yInches
  );
}

function pushHistoryStep(
  history: SlotHistory,
  snapshot: ElevationSlotState
): SlotHistory {
  const nextPast =
    history.past.length >= MAX_HISTORY_STEPS
      ? [...history.past.slice(history.past.length - MAX_HISTORY_STEPS + 1), snapshot]
      : [...history.past, snapshot];
  return {
    past: nextPast,
    future: [],
  };
}

/* ------------------------------------------------------------------ */
/* Grouped top toolbar (File / Edit / Export / Client & Money / View).  */
/* One shared compact button + labelled group so every toolbar control  */
/* looks and behaves the same. Groups that cannot fit at narrow widths  */
/* move into the "More" overflow menu (see App header) — nothing is     */
/* ever cut without a reachable menu entry.                             */
/* ------------------------------------------------------------------ */

interface ToolbarAction {
  key: string;
  label: string;
  fullLabel: string;
  icon: LucideIcon;
  onClick: () => void;
  active?: boolean;
  pressed?: boolean;
  primary?: boolean;
  disabled?: boolean;
}

function TbButton({
  label,
  fullLabel,
  icon: Icon,
  onClick,
  active = false,
  pressed,
  primary = false,
  disabled = false,
}: Omit<ToolbarAction, 'key' | 'onClick'> & { onClick: () => void }) {
  const tone = primary
    ? 'border-transparent bg-[#1D4ED8] text-white hover:bg-[#1E40AF] active:bg-[#1E3A8A] disabled:opacity-60'
    : active
      ? 'border-[#1D4ED8]/30 bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]/70'
      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 active:bg-slate-100';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={fullLabel}
      aria-label={fullLabel}
      aria-pressed={pressed}
      className={`h-8 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] disabled:opacity-45 disabled:cursor-not-allowed ${tone}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

function ToolbarGroup({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col justify-center px-2 first:pl-0 shrink-0">
      <span className="mb-1 text-[9px] font-semibold uppercase tracking-wider text-slate-400 leading-none">
        {label}
      </span>
      <div className="flex items-center gap-1">{children}</div>
    </div>
  );
}

function ToolbarDivider({ className = '' }: { className?: string }) {
  return (
    <div
      className={`w-px self-stretch my-2.5 bg-slate-200 mx-1 shrink-0 ${className}`}
      aria-hidden="true"
    />
  );
}

export default function App() {
  // Restore auto-saved workspace (Opt A & Opt B slots) synchronously on first render
  const [initialSaved] = useState(() => loadSavedWorkspace());

  const [workspace, setWorkspace] = useState<WorkspaceState>(() => ({
    activeOption: initialSaved.activeOption,
    slots: initialSaved.slots,
    history: {
      A: { past: [], future: [] },
      B: { past: [], future: [] },
    },
  }));

  const [activeFloorIndex, setActiveFloorIndex] = useState<number>(0);
  // Multi-select: the full selection is a list of ids; selectedId is the
  // primary (most recently selected) one, kept for single-select behaviour.
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedId =
    selectedIds.length > 0 ? selectedIds[selectedIds.length - 1] : null;
  // Drop-in replacement for the old setSelectedId: plain set / functional
  // form both collapse the selection to a single id (or clear it).
  const setSelectedId = useCallback(
    (next: string | null | ((prev: string | null) => string | null)) => {
      setSelectedIds((prev) => {
        const cur = prev.length > 0 ? prev[prev.length - 1] : null;
        const val =
          typeof next === 'function'
            ? (next as (p: string | null) => string | null)(cur)
            : next;
        return val ? [val] : [];
      });
    },
    []
  );
  const [snapEnabled, setSnapEnabled] = useState<boolean>(
    initialSaved.snapEnabled
  );

  /** Rayon-style layers + measure tool state (Pro-only, not persisted in slots) */
  const [hiddenLayers, setHiddenLayers] = useState<LayerId[]>([]);
  const [lockedLayers, setLockedLayers] = useState<LayerId[]>([]);
  const [measureMode, setMeasureMode] = useState<boolean>(false);
  const [measurePoints, setMeasurePoints] = useState<Array<{ x: number; y: number }>>([]);

  const toggleHiddenLayer = (id: LayerId) =>
    setHiddenLayers((prev) => (prev.includes(id) ? prev.filter((l) => l !== id) : [...prev, id]));
  const toggleLockedLayer = (id: LayerId) =>
    setLockedLayers((prev) => (prev.includes(id) ? prev.filter((l) => l !== id) : [...prev, id]));
  const handleMeasurePoint = (point: { x: number; y: number }) =>
    setMeasurePoints((prev) => (prev.length >= 2 ? [point] : [...prev, point]));
  const [datumSettings, setDatumSettings] = useState<DatumSettings>(
    () => initialSaved.datumSettings
  );
  const [compoundZoneEnabled, setCompoundZoneEnabled] = useState<boolean>(
    initialSaved.compoundZoneEnabled
  );
  const [libraryDrag, setLibraryDrag] = useState<LibraryDragState | null>(null);
  const libraryDragRef = useRef<LibraryDragState | null>(null);
  const isLibraryDragActive = libraryDrag !== null;

  const [confirmNewOpen, setConfirmNewOpen] = useState<boolean>(false);
  const [confirmCopyOpen, setConfirmCopyOpen] = useState<boolean>(false);
  const [copiedTarget, setCopiedTarget] = useState<OptionSlotId | null>(null);
  const [pendingPresetId, setPendingPresetId] = useState<PresetId | null>(null);
  const [isExportingPng, setIsExportingPng] = useState<boolean>(false);
  /** GLB export for Twinmotion: Export-menu request counter + busy state. */
  const [glbExportRequest, setGlbExportRequest] = useState<number>(0);
  const [isExportingGlb, setIsExportingGlb] = useState<boolean>(false);
  /** SketchUp Free .skp export: same request-counter pattern as GLB. */
  const [skpExportRequest, setSkpExportRequest] = useState<number>(0);
  const [isExportingSkp, setIsExportingSkp] = useState<boolean>(false);
  const [sheetModalOpen, setSheetModalOpen] = useState<boolean>(false);
  const [fourSideSheetOpen, setFourSideSheetOpen] = useState<boolean>(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState<boolean>(false);
  const [boqModalOpen, setBoqModalOpen] = useState<boolean>(false);
  const [presentationOpen, setPresentationOpen] = useState<boolean>(false);
  const [clientPackOpen, setClientPackOpen] = useState<boolean>(false);
  const [detailingOpen, setDetailingOpen] = useState<boolean>(false);
  const [estimateOpen, setEstimateOpen] = useState<boolean>(false);
  const [colourSchemeOpen, setColourSchemeOpen] = useState<boolean>(false);
  const [presentationImageUrl, setPresentationImageUrl] = useState<string | null>(null);
  const [userPresets, setUserPresets] = useState<UserPreset[]>(() => loadUserPresets());
  const [snapshots, setSnapshots] = useState<Snapshot[]>(() => loadSnapshots());
  const [pendingUserPresetId, setPendingUserPresetId] = useState<string | null>(null);
  const [pendingSnapshotId, setPendingSnapshotId] = useState<string | null>(null);
  const [isExportingSheet, setIsExportingSheet] = useState<boolean>(false);
  const [sheetOptions, setSheetOptions] = useState<SheetExportOptions>({
    paperSize: 'A4',
    optionSelection: 'both',
    projectName: '',
    clientName: '',
    drawingTitle: 'Front Elevation',
    showElementDimensions: true,
  });
  // Project Info / Zeeshan Ahmed branding — single source for the header, the
  // A3 sheet title block, the client presentation and estimate / BOQ headers.
  const [projectInfo, setProjectInfo] = useState<ProjectInfo>(() =>
    loadProjectInfo()
  );
  /** 2D canvas vs real 3D preview (design lives in state — nothing is lost). */
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  /** Click-to-place in 3D: library kind armed for the next wall click. */
  const [armedKind3d, setArmedKind3d] = useState<ElementKind | null>(null);
  /** Ghost placement reported by the 3D view during a library drag. */
  const libraryGhost3dRef = useRef<Omit<FacadeElement, 'id'> | null>(null);
  const handleLibraryGhost3d = useCallback(
    (placement: Omit<FacadeElement, 'id'> | null) => {
      libraryGhost3dRef.current = placement;
    },
    []
  );
  /** Active A3 print sheet (HTML) — rendered print-only until afterprint. */
  const [a3Print, setA3Print] = useState<{
    svgMarkup: string;
    scaleLabel: string;
  } | null>(null);
  const [referenceImage, setReferenceImage] = useState<{
    url: string;
    name: string;
  } | null>(null);
  const [pendingLoadedProject, setPendingLoadedProject] = useState<{
    fileName: string;
    project: ParsedProjectFile;
  } | null>(null);
  const [projectLoadError, setProjectLoadError] = useState<string | null>(null);

  const canvasRef = useRef<ElevationCanvasHandle>(null);
  const refImageInputRef = useRef<HTMLInputElement>(null);
  const projectFileInputRef = useRef<HTMLInputElement>(null);
  const refImageUrlRef = useRef<string | null>(null);
  const lastCoalesceRef = useRef<{
    option: OptionSlotId;
    key: string;
    time: number;
  } | null>(null);

  const { activeOption, slots, history } = workspace;
  const activeSlot = slots[activeOption];
  const activeHistory = history[activeOption];
  const otherOption: OptionSlotId = activeOption === 'A' ? 'B' : 'A';
  const otherSlot = slots[otherOption];

  const canUndo = activeHistory.past.length > 0;
  const canRedo = activeHistory.future.length > 0;

  const {
    upperFloors,
    parapetStyle,
    floorColors,
    floorFinishes,
    elements,
  } = activeSlot;
  // Two-side design: Front | Left Side | Right Side, each with its own
  // width and element list. Legacy elements (no side) are Front.
  const frontWidthFeet = activeSlot.plotWidthFeet;
  const sideWidthsFeet = activeSlot.sideWidthsFeet;
  const activeSide: FacadeSide = activeSlot.activeSide;
  const cornerSide = activeSlot.cornerSide;
  const plotWidthFeet = sideWidthsFeet[activeSide] ?? frontWidthFeet;
  const activeElements = elements.filter(
    (el) => (el.side ?? 'front') === activeSide
  );
  const sideCounts: Record<FacadeSide, number> = {
    front: elements.filter((el) => (el.side ?? 'front') === 'front').length,
    left: elements.filter((el) => el.side === 'left').length,
    right: elements.filter((el) => el.side === 'right').length,
    rear: elements.filter((el) => el.side === 'rear').length,
  };

  /**
   * Updates the active option slot and records a clean per-slot Undo step.
   * Continuous gestures (drag/resize) call beginHistoryBatch once then pass skipHistory: true.
   */
  const updateActiveSlot = useCallback(
    (
      updater: (prev: ElevationSlotState) => ElevationSlotState,
      options?: { skipHistory?: boolean; coalesceKey?: string }
    ) => {
      const skipHistory = options?.skipHistory ?? false;
      const coalesceKey = options?.coalesceKey;
      const now = Date.now();

      let shouldCoalesce = false;
      if (!skipHistory && coalesceKey) {
        const last = lastCoalesceRef.current;
        if (
          last &&
          last.option === activeOption &&
          last.key === coalesceKey &&
          now - last.time <= COALESCE_WINDOW_MS
        ) {
          shouldCoalesce = true;
        }
        lastCoalesceRef.current = { option: activeOption, key: coalesceKey, time: now };
      } else if (!skipHistory) {
        lastCoalesceRef.current = null;
      }

      setWorkspace((prev) => {
        const opt = prev.activeOption;
        const currentSlot = prev.slots[opt];
        const nextSlot = updater(currentSlot);

        if (areSlotsEqual(currentSlot, nextSlot)) {
          return prev;
        }

        const nextHistory =
          skipHistory || shouldCoalesce
            ? prev.history
            : {
                ...prev.history,
                [opt]: pushHistoryStep(prev.history[opt], currentSlot),
              };

        return {
          ...prev,
          slots: {
            ...prev.slots,
            [opt]: nextSlot,
          },
          history: nextHistory,
        };
      });
    },
    [activeOption]
  );

  /**
   * Captures one pre-gesture snapshot on the active slot before a live drag/resize stream.
   */
  const handleBeginHistoryBatch = useCallback(() => {
    lastCoalesceRef.current = null;
    setWorkspace((prev) => {
      const opt = prev.activeOption;
      return {
        ...prev,
        history: {
          ...prev.history,
          [opt]: pushHistoryStep(prev.history[opt], prev.slots[opt]),
        },
      };
    });
  }, []);

  const handleUndo = useCallback(() => {
    lastCoalesceRef.current = null;
    setWorkspace((prev) => {
      const opt = prev.activeOption;
      const slotHist = prev.history[opt];
      if (slotHist.past.length === 0) return prev;

      const previousSlot = slotHist.past[slotHist.past.length - 1];
      const nextPast = slotHist.past.slice(0, -1);
      const nextFuture = [prev.slots[opt], ...slotHist.future].slice(
        0,
        MAX_HISTORY_STEPS
      );

      return {
        ...prev,
        slots: {
          ...prev.slots,
          [opt]: previousSlot,
        },
        history: {
          ...prev.history,
          [opt]: {
            past: nextPast,
            future: nextFuture,
          },
        },
      };
    });
  }, []);

  const handleRedo = useCallback(() => {
    lastCoalesceRef.current = null;
    setWorkspace((prev) => {
      const opt = prev.activeOption;
      const slotHist = prev.history[opt];
      if (slotHist.future.length === 0) return prev;

      const [nextSlot, ...restFuture] = slotHist.future;
      const nextPast =
        slotHist.past.length >= MAX_HISTORY_STEPS
          ? [
              ...slotHist.past.slice(slotHist.past.length - MAX_HISTORY_STEPS + 1),
              prev.slots[opt],
            ]
          : [...slotHist.past, prev.slots[opt]];

      return {
        ...prev,
        slots: {
          ...prev.slots,
          [opt]: nextSlot,
        },
        history: {
          ...prev.history,
          [opt]: {
            past: nextPast,
            future: restFuture,
          },
        },
      };
    });
  }, []);

  const model = useMemo(
    () =>
      computeElevationModel(
        plotWidthFeet,
        upperFloors,
        datumSettings.plinthHeightInches
      ),
    [plotWidthFeet, upperFloors, datumSettings.plinthHeightInches]
  );

  const frontModel = useMemo(
    () =>
      computeElevationModel(
        frontWidthFeet,
        upperFloors,
        datumSettings.plinthHeightInches
      ),
    [frontWidthFeet, upperFloors, datumSettings.plinthHeightInches]
  );

  const handleSwitchSide = useCallback(
    (side: FacadeSide) => {
      setSelectedIds([]);
      libraryDragRef.current = null;
      setLibraryDrag(null);
      updateActiveSlot(
        (slot) => ({
          ...slot,
          activeSide: side,
          cornerSide:
            side === 'left' || side === 'right' ? side : slot.cornerSide,
        }),
        { skipHistory: true }
      );
    },
    [updateActiveSlot]
  );

  // Keep the selection and activeFloorIndex valid after Undo / Redo / floor edits
  useEffect(() => {
    setSelectedIds((prev) => {
      const next = prev.filter((id) => elements.some((el) => el.id === id));
      return next.length === prev.length ? prev : next;
    });
  }, [elements]);

  useEffect(() => {
    if (activeFloorIndex >= model.floors.length) {
      setActiveFloorIndex(Math.max(0, model.floors.length - 1));
    }
  }, [activeFloorIndex, model.floors.length]);

  // Automatically save both option slots, datum settings, and preferences to browser localStorage
  useEffect(() => {
    saveWorkspace({
      activeOption,
      slots,
      snapEnabled,
      datumSettings,
      compoundZoneEnabled,
    });
  }, [activeOption, slots, snapEnabled, datumSettings, compoundZoneEnabled]);

  // Persist Project Info (localStorage) and keep the sheet title block in
  // sync with it — one fill, everywhere.
  useEffect(() => {
    saveProjectInfo(projectInfo);
    setSheetOptions((prev) =>
      prev.projectName === projectInfo.projectName &&
      prev.clientName === projectInfo.clientName
        ? prev
        : {
            ...prev,
            projectName: projectInfo.projectName,
            clientName: projectInfo.clientName,
          }
    );
  }, [projectInfo]);

  // A3 print flow: once the print sheet is rendered, open the browser print
  // dialog (Save as PDF); clean up the print class + sheet afterwards.
  useEffect(() => {
    if (!a3Print) return;
    document.body.classList.add('print-a3');
    const timer = window.setTimeout(() => window.print(), 200);
    const handleAfterPrint = () => {
      document.body.classList.remove('print-a3');
      setA3Print(null);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('print-a3');
    };
  }, [a3Print]);

  // Clear quiet "Copied to Opt X" feedback after 2 seconds
  useEffect(() => {
    if (!copiedTarget) return;
    const timer = window.setTimeout(() => setCopiedTarget(null), 2000);
    return () => window.clearTimeout(timer);
  }, [copiedTarget]);

  // Revoke any active reference-image object URL on unmount
  useEffect(() => {
    return () => {
      if (refImageUrlRef.current) {
        URL.revokeObjectURL(refImageUrlRef.current);
        refImageUrlRef.current = null;
      }
    };
  }, []);

  const handleOpenReferenceImagePicker = useCallback(() => {
    refImageInputRef.current?.click();
  }, []);

  const handleReferenceImageFileChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (file.type && !file.type.startsWith('image/')) return;

      const nextUrl = URL.createObjectURL(file);
      if (refImageUrlRef.current) {
        URL.revokeObjectURL(refImageUrlRef.current);
      }
      refImageUrlRef.current = nextUrl;
      setReferenceImage({ url: nextUrl, name: file.name });
    },
    []
  );

  const handleCloseReferenceImage = useCallback(() => {
    if (refImageUrlRef.current) {
      URL.revokeObjectURL(refImageUrlRef.current);
      refImageUrlRef.current = null;
    }
    setReferenceImage(null);
  }, []);

  const selectedElement = useMemo(
    () => (selectedId ? elements.find((el) => el.id === selectedId) ?? null : null),
    [elements, selectedId]
  );

  const selectedElements = useMemo(
    () =>
      selectedIds
        .map((id) => elements.find((el) => el.id === id))
        .filter((el): el is FacadeElement => Boolean(el)),
    [elements, selectedIds]
  );

  /** Canvas selection: shift-click toggles membership, plain click selects only that element. */
  const handleCanvasSelect = useCallback(
    (id: string | null, opts?: { shiftKey?: boolean }) => {
      if (id === null) {
        setSelectedIds([]);
        return;
      }
      if (opts?.shiftKey) {
        setSelectedIds((prev) =>
          prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
        return;
      }
      setSelectedIds([id]);
    },
    []
  );

  const handleSwitchOption = useCallback(
    (nextOption: OptionSlotId) => {
      if (nextOption === activeOption) return;
      lastCoalesceRef.current = null;
      setWorkspace((prev) => ({
        ...prev,
        activeOption: nextOption,
      }));
      setSelectedId(null);
      setActiveFloorIndex(0);
      setCopiedTarget(null);
      libraryDragRef.current = null;
      setLibraryDrag(null);
    },
    [activeOption]
  );

  const performCopyToOtherOption = useCallback(() => {
    lastCoalesceRef.current = null;
    setWorkspace((prev) => {
      const srcOpt = prev.activeOption;
      const dstOpt: OptionSlotId = srcOpt === 'A' ? 'B' : 'A';
      const source = prev.slots[srcOpt];
      const targetPrev = prev.slots[dstOpt];

      const clonedSlot: ElevationSlotState = {
        plotWidthFeet: source.plotWidthFeet,
        sideWidthsFeet: { ...source.sideWidthsFeet },
        activeSide: source.activeSide,
        cornerSide: source.cornerSide,
        sideConvention: source.sideConvention,
        upperFloors: source.upperFloors,
        parapetStyle: source.parapetStyle,
        floorColors: { ...source.floorColors },
        floorFinishes: { ...source.floorFinishes },
        elements: source.elements.map((el) => ({
          ...el,
          id: createElementId(),
        })),
      };

      return {
        ...prev,
        slots: {
          ...prev.slots,
          [dstOpt]: clonedSlot,
        },
        history: {
          ...prev.history,
          [dstOpt]: pushHistoryStep(prev.history[dstOpt], targetPrev),
        },
      };
    });
    setConfirmCopyOpen(false);
    setCopiedTarget(otherOption);
  }, [otherOption]);

  const handleRequestCopyToOtherOption = useCallback(() => {
    if (otherSlot.elements.length > 0) {
      setConfirmCopyOpen(true);
    } else {
      performCopyToOtherOption();
    }
  }, [otherSlot.elements.length, performCopyToOtherOption]);

  const handleUpperFloorsChange = useCallback(
    (next: number) => {
      const clamped = Math.min(MAX_UPPER_FLOORS, Math.max(MIN_UPPER_FLOORS, next));

      const prevModel = computeElevationModel(
        plotWidthFeet,
        upperFloors,
        datumSettings.plinthHeightInches
      );
      const nextModel = computeElevationModel(
        plotWidthFeet,
        clamped,
        datumSettings.plinthHeightInches
      );
      const roofDelta = nextModel.parapetTopInches - prevModel.parapetTopInches;

      setActiveFloorIndex((prev) => Math.min(prev, nextModel.floors.length - 1));
      updateActiveSlot((slot) => ({
        ...slot,
        upperFloors: clamped,
        elements: slot.elements
          .map((el) => {
            if (
              isRoofElementKind(el.kind) &&
              el.yInches >= prevModel.terraceLevelInches
            ) {
              const elModel = computeElevationModel(
                slot.sideWidthsFeet[el.side ?? 'front'] ?? slot.plotWidthFeet,
                clamped,
                datumSettings.plinthHeightInches
              );
              const shifted = clampElementPosition(
                el.xInches,
                el.yInches + roofDelta,
                el.widthInches,
                el.heightInches,
                elModel,
                el.kind
              );
              return {
                ...el,
                xInches: shifted.xInches,
                yInches: shifted.yInches,
              };
            }
            return el;
          })
          .filter(
            (el) =>
              isRoofElementKind(el.kind) ||
              el.yInches < nextModel.parapetTopInches
          ),
      }));
    },
    [
      plotWidthFeet,
      upperFloors,
      datumSettings.plinthHeightInches,
      updateActiveSlot,
    ]
  );

  const handleDatumSettingsChange = useCallback(
    (next: DatumSettings) => {
      const prevPlinth = datumSettings.plinthHeightInches;
      const nextPlinth = next.plinthHeightInches;
      setDatumSettings(next);

      if (nextPlinth !== prevPlinth) {
        const delta = nextPlinth - prevPlinth;
        const shiftSlotElements = (slot: ElevationSlotState): ElevationSlotState => {
          if (slot.elements.length === 0) return slot;
          return {
            ...slot,
            elements: slot.elements.map((el) => {
              const aboveOldPlinth =
                prevPlinth > 0 ? el.yInches >= prevPlinth : el.yInches > 0;
              if (!aboveOldPlinth) return el;
              const elModel = computeElevationModel(
                slot.sideWidthsFeet[el.side ?? 'front'] ?? slot.plotWidthFeet,
                slot.upperFloors,
                nextPlinth
              );
              const clamped = clampElementPosition(
                el.xInches,
                el.yInches + delta,
                el.widthInches,
                el.heightInches,
                elModel,
                el.kind
              );
              return {
                ...el,
                xInches: clamped.xInches,
                yInches: clamped.yInches,
              };
            }),
          };
        };

        setWorkspace((prev) => ({
          ...prev,
          slots: {
            A: shiftSlotElements(prev.slots.A),
            B: shiftSlotElements(prev.slots.B),
          },
        }));
      }
    },
    [datumSettings.plinthHeightInches]
  );

  const handleParapetStyleChange = useCallback(
    (nextStyle: ParapetStyle) => {
      updateActiveSlot((slot) => ({ ...slot, parapetStyle: nextStyle }));
    },
    [updateActiveSlot]
  );

  const handleFloorColorChange = useCallback(
    (floorIndex: number, exactHex: string) => {
      updateActiveSlot(
        (slot) => ({
          ...slot,
          floorColors: { ...slot.floorColors, [floorIndex]: exactHex },
        }),
        { coalesceKey: `floor-color:${floorIndex}` }
      );
    },
    [updateActiveSlot]
  );

  const handleFloorFinishChange = useCallback(
    (floorIndex: number, finish: WallFinish) => {
      updateActiveSlot((slot) => ({
        ...slot,
        floorFinishes: { ...slot.floorFinishes, [floorIndex]: finish },
      }));
    },
    [updateActiveSlot]
  );

  const handleFloorMaterialChange = useCallback(
    (floorIndex: number, exactHex: string, finish: WallFinish) => {
      updateActiveSlot((slot) => ({
        ...slot,
        floorColors: { ...slot.floorColors, [floorIndex]: exactHex },
        floorFinishes: { ...slot.floorFinishes, [floorIndex]: finish },
      }));
    },
    [updateActiveSlot]
  );

  const handlePlotWidthChange = useCallback(
    (nextFeet: number) => {
      updateActiveSlot(
        (slot) => {
          if (slot.activeSide === 'front' || slot.activeSide === 'rear') {
            const widthIn = nextFeet * 12;
            return {
              ...slot,
              plotWidthFeet: nextFeet,
              sideWidthsFeet: { ...slot.sideWidthsFeet, front: nextFeet, rear: nextFeet },
              elements: slot.elements.map((el) => {
                if ((el.side ?? 'front') !== 'front' && el.side !== 'rear') return el;
                const xInches = Math.min(Math.max(0, widthIn - el.widthInches), Math.max(0, el.xInches));
                return xInches === el.xInches ? el : { ...el, xInches };
              }),
            };
          }
          // Left/Right width = one physical building depth: keep both in
          // sync. Left elements shift with the depth so the front corner
          // (right edge, outside-v2) stays anchored; all side elements are
          // clamped inside the new depth so nothing spills past the rear.
          const deltaIn = (nextFeet - slot.sideWidthsFeet.left) * 12;
          const depthIn = nextFeet * 12;
          return {
            ...slot,
            sideWidthsFeet: {
              ...slot.sideWidthsFeet,
              left: nextFeet,
              right: nextFeet,
            },
            elements: slot.elements.map((el) => {
              if (el.side !== 'left' && el.side !== 'right') return el;
              const shifted =
                el.side === 'left' ? el.xInches + deltaIn : el.xInches;
              const maxX = Math.max(0, depthIn - el.widthInches);
              const xInches = Math.min(maxX, Math.max(0, shifted));
              return xInches === el.xInches ? el : { ...el, xInches };
            }),
          };
        },
        { coalesceKey: `plot-width:${activeSide}` }
      );
    },
    [updateActiveSlot, activeSide]
  );

  const handleUpdateElement = useCallback(
    (
      id: string,
      patch: Partial<FacadeElement>,
      options?: { skipHistory?: boolean; disableCoalesce?: boolean }
    ) => {
      let coalesceKey: string | undefined;
      if (!options?.skipHistory && !options?.disableCoalesce) {
        const isStylePatch =
          'style' in patch ||
          'borderStyle' in patch ||
          'railingStyle' in patch ||
          'frameStyle' in patch ||
          'divisions' in patch;
        if (!isStylePatch) {
          if ('color' in patch) {
            coalesceKey = `el-color:${id}`;
          } else if ('depthShadow' in patch) {
            coalesceKey = `el-depth:${id}`;
          } else if ('label' in patch) {
            coalesceKey = `el-label:${id}`;
          } else if (
            'xInches' in patch ||
            'yInches' in patch ||
            'widthInches' in patch ||
            'heightInches' in patch
          ) {
            coalesceKey = `el-geom:${id}`;
          }
        }
      }

      updateActiveSlot(
        (slot) => {
          // Locked layers cannot be edited (Rayon-style layer lock).
          const targetEl = slot.elements.find((el) => el.id === id);
          if (targetEl && isLayerLocked(lockedLayers, getElementLayer(targetEl.kind))) {
            return slot;
          }
          return {
            ...slot,
            elements: slot.elements.map((el) =>
              el.id === id ? { ...el, ...patch } : el
            ),
          };
        },
        {
          skipHistory: options?.skipHistory,
          coalesceKey,
        }
      );
    },
    [updateActiveSlot, lockedLayers]
  );

  const handleDeleteElement = useCallback(
    (id: string) => {
      updateActiveSlot((slot) => {
        const targetEl = slot.elements.find((el) => el.id === id);
        if (targetEl && isLayerLocked(lockedLayers, getElementLayer(targetEl.kind))) return slot;
        return {
          ...slot,
          elements: slot.elements.filter((el) => el.id !== id),
        };
      });
      setSelectedId((prev) => (prev === id ? null : prev));
    },
    [updateActiveSlot, lockedLayers]
  );

  const handleDuplicateElement = useCallback(
    (id: string) => {
      const source = elements.find((el) => el.id === id);
      if (!source) return;
      if (isLayerLocked(lockedLayers, getElementLayer(source.kind))) return;

      const offset = 12; // 1'-0" horizontal offset
      let nextX = source.xInches + offset;
      let nextY = source.yInches;

      if (nextX + source.widthInches > model.plotWidthInches) {
        nextX = Math.max(0, source.xInches - offset);
      }
      // If full-width band/cornice, offset vertically instead so duplicate is immediately visible
      if (source.widthInches >= model.plotWidthInches - 6) {
        nextX = 0;
        nextY =
          source.yInches - 18 >= 0
            ? source.yInches - 18
            : Math.min(
                getMaxElevationTopInches(model, source.kind) - source.heightInches,
                source.yInches + 18
              );
      }

      const clamped = clampElementPosition(
        nextX,
        nextY,
        source.widthInches,
        source.heightInches,
        model,
        source.kind
      );

      const copy: FacadeElement = {
        ...source,
        id: createElementId(),
        xInches: clamped.xInches,
        yInches: clamped.yInches,
      };

      updateActiveSlot((slot) => ({
        ...slot,
        elements: [...slot.elements, copy],
      }));
      setSelectedId(copy.id);
    },
    [elements, model, updateActiveSlot, lockedLayers]
  );

  const handleMirrorElement = useCallback(
    (id: string) => {
      updateActiveSlot((slot) => {
        const targetEl = slot.elements.find((el) => el.id === id);
        if (targetEl && isLayerLocked(lockedLayers, getElementLayer(targetEl.kind))) return slot;
        return {
          ...slot,
          elements: slot.elements.map((el) =>
            el.id === id ? { ...el, mirrored: !el.mirrored } : el
          ),
        };
      });
    },
    [updateActiveSlot, lockedLayers]
  );

  const handleCopyUpElement = useCallback(
    (id: string) => {
      const source = elements.find((el) => el.id === id);
      if (!source) return;
      if (isLayerLocked(lockedLayers, getElementLayer(source.kind))) return;
      if (source.yInches >= model.terraceLevelInches) return;

      const currentFloor = findElementFloor(
        model,
        source.yInches,
        source.heightInches
      );
      const floorAbove = model.floors[currentFloor.index + 1];
      if (!floorAbove) return;

      const sillOffset = source.yInches - currentFloor.floorLevelInches;
      const targetY = floorAbove.floorLevelInches + sillOffset;
      const clamped = clampElementPosition(
        source.xInches,
        targetY,
        source.widthInches,
        source.heightInches,
        model,
        source.kind
      );

      const copy: FacadeElement = {
        ...source,
        id: createElementId(),
        xInches: clamped.xInches,
        yInches: clamped.yInches,
      };

      updateActiveSlot((slot) => ({
        ...slot,
        elements: [...slot.elements, copy],
      }));
      setSelectedId(copy.id);
    },
    [elements, model, updateActiveSlot, lockedLayers]
  );

  const handleArrayElement = useCallback(
    (id: string, count: number, gapInches: number) => {
      const source = elements.find((el) => el.id === id);
      if (!source) return;
      if (isLayerLocked(lockedLayers, getElementLayer(source.kind))) return;

      const safeCount = Math.min(50, Math.max(0, Math.floor(count)));
      const safeGap = Math.max(0, Math.round(gapInches));
      if (safeCount <= 0) return;

      const step = source.widthInches + safeGap;
      if (step <= 0) return;

      const copies: FacadeElement[] = [];
      for (let i = 1; i <= safeCount; i++) {
        const nextX = source.xInches + i * step;
        if (nextX + source.widthInches > model.plotWidthInches + 0.001) {
          break;
        }
        const clamped = clampElementPosition(
          nextX,
          source.yInches,
          source.widthInches,
          source.heightInches,
          model,
          source.kind
        );
        copies.push({
          ...source,
          id: createElementId(),
          xInches: clamped.xInches,
          yInches: clamped.yInches,
        });
      }

      if (copies.length === 0) return;

      updateActiveSlot((slot) => ({
        ...slot,
        elements: [...slot.elements, ...copies],
      }));
    },
    [elements, model, updateActiveSlot, lockedLayers]
  );

  const handleBringForwardElement = useCallback(
    (id: string) => {
      updateActiveSlot((slot) => {
        const idx = slot.elements.findIndex((el) => el.id === id);
        if (idx === -1 || idx >= slot.elements.length - 1) return slot;
        if (isLayerLocked(lockedLayers, getElementLayer(slot.elements[idx].kind))) return slot;

        const target = slot.elements[idx];
        let destIndex = idx + 1;
        for (let j = idx + 1; j < slot.elements.length; j++) {
          if (elementsOverlap(target, slot.elements[j])) {
            destIndex = j;
            break;
          }
        }

        const next = [...slot.elements];
        const [moved] = next.splice(idx, 1);
        next.splice(destIndex, 0, moved);
        return { ...slot, elements: next };
      });
    },
    [updateActiveSlot, lockedLayers]
  );

  const handleSendBackwardElement = useCallback(
    (id: string) => {
      updateActiveSlot((slot) => {
        const idx = slot.elements.findIndex((el) => el.id === id);
        if (idx <= 0) return slot;
        if (isLayerLocked(lockedLayers, getElementLayer(slot.elements[idx].kind))) return slot;

        const target = slot.elements[idx];
        let destIndex = idx - 1;
        for (let j = idx - 1; j >= 0; j--) {
          if (elementsOverlap(target, slot.elements[j])) {
            destIndex = j;
            break;
          }
        }

        const next = [...slot.elements];
        const [moved] = next.splice(idx, 1);
        next.splice(destIndex, 0, moved);
        return { ...slot, elements: next };
      });
    },
    [updateActiveSlot, lockedLayers]
  );

  const handleConfirmNewElevation = () => {
    updateActiveSlot(() => getDefaultSlotState());
    setActiveFloorIndex(0);
    setSelectedId(null);
    setConfirmNewOpen(false);
  };

  const applyStarterPreset = useCallback(
    (presetId: PresetId) => {
      const built = buildStarterPreset(presetId, frontWidthFeet);
      const plinthDelta = datumSettings.plinthHeightInches - PLINTH_INCHES;
      const adjustedElements =
        plinthDelta === 0
          ? built.elements
          : (() => {
              const targetModel = computeElevationModel(
                frontWidthFeet,
                built.upperFloors,
                datumSettings.plinthHeightInches
              );
              return built.elements.map((el) => {
                if (el.yInches < PLINTH_INCHES) return el;
                const elWidth =
                  built.sideWidthsFeet?.[el.side ?? 'front'] ?? frontWidthFeet;
                const elModel =
                  elWidth === frontWidthFeet
                    ? targetModel
                    : computeElevationModel(
                        elWidth,
                        built.upperFloors,
                        datumSettings.plinthHeightInches
                      );
                const clamped = clampElementPosition(
                  el.xInches,
                  el.yInches + plinthDelta,
                  el.widthInches,
                  el.heightInches,
                  elModel,
                  el.kind
                );
                return {
                  ...el,
                  xInches: clamped.xInches,
                  yInches: clamped.yInches,
                };
              });
            })();

      updateActiveSlot((slot) => ({
        ...slot,
        sideWidthsFeet: built.sideWidthsFeet ?? slot.sideWidthsFeet,
        activeSide: built.activeSide ?? 'front',
        cornerSide: built.cornerSide ?? slot.cornerSide,
        upperFloors: built.upperFloors,
        parapetStyle: built.parapetStyle,
        floorColors: built.floorColors,
        floorFinishes: built.floorFinishes,
        elements: adjustedElements,
      }));
      setActiveFloorIndex(0);
      setSelectedId(null);
      setPendingPresetId(null);
    },
    [frontWidthFeet, datumSettings.plinthHeightInches, updateActiveSlot]
  );

  const handleRequestPreset = useCallback(
    (presetId: PresetId) => {
      if (elements.length > 0) {
        setPendingPresetId(presetId);
      } else {
        applyStarterPreset(presetId);
      }
    },
    [elements.length, applyStarterPreset]
  );

  const pendingPresetMeta = pendingPresetId
    ? STARTER_PRESETS.find((p) => p.id === pendingPresetId) ?? null
    : null;

  const pendingUserPreset =
    pendingUserPresetId !== null
      ? userPresets.find((preset) => preset.id === pendingUserPresetId) ?? null
      : null;

  const pendingSnapshot =
    pendingSnapshotId !== null
      ? snapshots.find((snap) => snap.id === pendingSnapshotId) ?? null
      : null;

  /** Move every selected element by dx/dy inches (each clamped to the plot). */
  const handleNudgeSelected = useCallback(
    (dxInches: number, dyInches: number) => {
      if (selectedIds.length === 0) return;
      const ids = new Set(selectedIds);
      updateActiveSlot((slot) => ({
        ...slot,
        elements: slot.elements.map((el) => {
          if (!ids.has(el.id)) return el;
          if (isLayerLocked(lockedLayers, getElementLayer(el.kind))) return el;
          const clamped = clampElementPosition(
            el.xInches + dxInches,
            el.yInches + dyInches,
            el.widthInches,
            el.heightInches,
            model,
            el.kind
          );
          return { ...el, xInches: clamped.xInches, yInches: clamped.yInches };
        }),
      }));
    },
    [selectedIds, updateActiveSlot, lockedLayers, model]
  );

  /** Delete every selected element. */
  const handleDeleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const ids = new Set(selectedIds);
    updateActiveSlot((slot) => ({
      ...slot,
      elements: slot.elements.filter(
        (el) =>
          !ids.has(el.id) ||
          isLayerLocked(lockedLayers, getElementLayer(el.kind))
      ),
    }));
    setSelectedIds([]);
  }, [selectedIds, updateActiveSlot, lockedLayers]);

  /** Duplicate every selected element (1'-0" offset, same as single duplicate). */
  const handleDuplicateSelected = useCallback(() => {
    if (selectedElements.length === 0) return;
    const offset = 12;
    const copies: FacadeElement[] = [];
    for (const source of selectedElements) {
      if (isLayerLocked(lockedLayers, getElementLayer(source.kind))) continue;
      let nextX = source.xInches + offset;
      let nextY = source.yInches;
      if (nextX + source.widthInches > model.plotWidthInches) {
        nextX = Math.max(0, source.xInches - offset);
      }
      if (source.widthInches >= model.plotWidthInches - 6) {
        nextX = 0;
        nextY =
          source.yInches - 18 >= 0
            ? source.yInches - 18
            : Math.min(
                getMaxElevationTopInches(model, source.kind) - source.heightInches,
                source.yInches + 18
              );
      }
      const clamped = clampElementPosition(
        nextX,
        nextY,
        source.widthInches,
        source.heightInches,
        model,
        source.kind
      );
      copies.push({
        ...source,
        id: createElementId(),
        xInches: clamped.xInches,
        yInches: clamped.yInches,
      });
    }
    if (copies.length === 0) return;
    updateActiveSlot((slot) => ({
      ...slot,
      elements: [...slot.elements, ...copies],
    }));
    setSelectedIds(copies.map((c) => c.id));
  }, [selectedElements, model, updateActiveSlot, lockedLayers]);

  /**
   * Applies a full saved slot (user preset or snapshot) to the active option,
   * shifting elements for a non-default plinth exactly like starter presets.
   */
  const applySlotState = useCallback(
    (slot: ElevationSlotState) => {
      const plinthDelta = datumSettings.plinthHeightInches - PLINTH_INCHES;
      const adjustedElements =
        plinthDelta === 0
          ? slot.elements
          : (() => {
              const targetModel = computeElevationModel(
                slot.plotWidthFeet,
                slot.upperFloors,
                datumSettings.plinthHeightInches
              );
              return slot.elements.map((el) => {
                if (el.yInches < PLINTH_INCHES) return el;
                const elModel = computeElevationModel(
                  slot.sideWidthsFeet[el.side ?? 'front'] ?? slot.plotWidthFeet,
                  slot.upperFloors,
                  datumSettings.plinthHeightInches
                );
                const clamped = clampElementPosition(
                  el.xInches,
                  el.yInches + plinthDelta,
                  el.widthInches,
                  el.heightInches,
                  elModel,
                  el.kind
                );
                return { ...el, xInches: clamped.xInches, yInches: clamped.yInches };
              });
            })();
      updateActiveSlot(() => ({
        plotWidthFeet: slot.plotWidthFeet,
        sideWidthsFeet: { ...slot.sideWidthsFeet },
        activeSide: slot.activeSide,
        cornerSide: slot.cornerSide,
        sideConvention: slot.sideConvention,
        upperFloors: slot.upperFloors,
        parapetStyle: slot.parapetStyle,
        floorColors: { ...slot.floorColors },
        floorFinishes: { ...slot.floorFinishes },
        elements: adjustedElements,
      }));
      setActiveFloorIndex(0);
      setSelectedIds([]);
    },
    [datumSettings.plinthHeightInches, updateActiveSlot]
  );

  const handleSaveUserPreset = useCallback(
    (name: string) => {
      setUserPresets(saveUserPreset(name, activeSlot));
    },
    [activeSlot]
  );

  const handleRequestUserPreset = useCallback(
    (id: string) => {
      if (elements.length > 0) {
        setPendingUserPresetId(id);
      } else {
        const preset = userPresets.find((preset) => preset.id === id);
        if (preset) applySlotState(preset.slot);
      }
    },
    [elements.length, userPresets, applySlotState]
  );

  const handleSaveSnapshot = useCallback(
    (name: string) => {
      setSnapshots(saveSnapshot(name, activeSlot));
    },
    [activeSlot]
  );

  const handleRequestSnapshotRestore = useCallback(
    (id: string) => {
      if (elements.length > 0) {
        setPendingSnapshotId(id);
      } else {
        const snap = snapshots.find((item) => item.id === id);
        if (snap) applySlotState(snap.slot);
      }
    },
    [elements.length, snapshots, applySlotState]
  );

  /** Colour Scheme Generator apply: ground floor = accent, upper floors = base. */
  const handleApplyColourScheme = useCallback(
    (scheme: ColourScheme) => {
      updateActiveSlot((slot) => {
        const nextColors: Record<number, string> = { ...slot.floorColors };
        for (const floor of model.floors) {
          nextColors[floor.index] =
            floor.index === 0 ? scheme.accent.hex : scheme.base.hex;
        }
        return { ...slot, floorColors: nextColors };
      });
      setColourSchemeOpen(false);
    },
    [model.floors, updateActiveSlot]
  );

  /** Capture the live canvas SVG as an image for the presentation sheet. */
  const handleOpenPresentation = useCallback(() => {
    const svgEl = canvasRef.current?.getSvgElement();
    if (svgEl) {
      const url = elevationSvgToObjectUrl(svgEl);
      setPresentationImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } else {
      setPresentationImageUrl(null);
    }
    setPresentationOpen(true);
  }, []);

  const handleOpenClientPack = useCallback(() => {
    const svgEl = canvasRef.current?.getSvgElement();
    if (svgEl) {
      const url = elevationSvgToObjectUrl(svgEl);
      setPresentationImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    } else {
      setPresentationImageUrl(null);
    }
    setClientPackOpen(true);
  }, []);

  const buildExportBasename = () => {
    const widthSlug = String(model.plotWidthFeet).replace('.', '_');
    const codeSlug = model.buildingCode.toLowerCase().replace('+', '');
    const optSlug = activeOption.toLowerCase();
    return `facade-studio-opt-${optSlug}-${activeSide}-${codeSlug}-${widthSlug}ft`;
  };

  const handleDownloadPng = async () => {
    const svgEl = canvasRef.current?.getSvgElement();
    if (!svgEl || isExportingPng) return;

    const filename = `${buildExportBasename()}.png`;

    setIsExportingPng(true);
    try {
      await exportElevationSvgToPng(svgEl, filename);
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleDownloadDxf = () => {
    const filename = `${buildExportBasename()}.dxf`;
    exportElevationToDxf(model, parapetStyle, activeElements, filename);
  };

  /** File name for the Twinmotion GLB: `<project-name-or-preset>-facade.glb`. */
  const glbFileName = (() => {
    const slug = (s: string) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'facade';
    const base = projectInfo.projectName.trim()
      ? slug(projectInfo.projectName)
      : buildExportBasename();
    return `${base}-facade.glb`;
  })();

  /**
   * Export-menu GLB: the 3D scene only exists inside the 3D preview, so
   * open it and ask it to export once the live scene has built.
   */
  const handleDownloadGlb = () => {
    if (isExportingGlb) return;
    setIsExportingGlb(true);
    setGlbExportRequest((n) => n + 1);
    setViewMode('3d');
  };

  const skpFileName = glbFileName.replace(/\.glb$/i, '.skp');

  /** SketchUp Free: real .skp, then Import → My Device in SketchUp web. */
  const handleDownloadSkp = () => {
    if (isExportingSkp) return;
    setIsExportingSkp(true);
    setSkpExportRequest((n) => n + 1);
    setViewMode('3d');
  };

  const handleDownloadSvg = () => {
    const svgEl = canvasRef.current?.getSvgElement();
    if (!svgEl) return;
    const filename = `${buildExportBasename()}.svg`;
    exportElevationSvgToFile(svgEl, filename);
  };

  const handleSaveProject = useCallback(async () => {
    let vendorTextures: Awaited<ReturnType<typeof vendorDbAll>> = [];
    try {
      vendorTextures = await vendorDbAll();
    } catch {
      vendorTextures = [];
    }
    const payload = serializeProject({
      vendorTextures,
      activeOption,
      snapEnabled,
      datumSettings,
      compoundZoneEnabled,
      slots,
      sheetOptions,
      projectInfo,
    });
    const filename = buildProjectFilename(activeSlot, projectInfo.projectName);
    downloadProjectJson(payload, filename);
  }, [
    activeOption,
    activeSlot,
    compoundZoneEnabled,
    datumSettings,
    projectInfo,
    sheetOptions,
    slots,
    snapEnabled,
  ]);

  const handleOpenLoadProjectPicker = useCallback(() => {
    projectFileInputRef.current?.click();
  }, []);

  const handleProjectFileChange = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      try {
        const text = await file.text();
        const result = parseProjectJson(text);
        if (result.ok === false) {
          setProjectLoadError(result.error);
          return;
        }
        setProjectLoadError(null);
        setPendingLoadedProject({
          fileName: file.name,
          project: result.data,
        });
      } catch {
        setProjectLoadError('Could not read the selected project file.');
      }
    },
    []
  );

  const handleConfirmLoadProject = useCallback(() => {
    if (!pendingLoadedProject) return;
    const { project } = pendingLoadedProject;

    lastCoalesceRef.current = null;
    libraryDragRef.current = null;
    setLibraryDrag(null);
    setSelectedId(null);
    setActiveFloorIndex(0);
    setCopiedTarget(null);

    setWorkspace({
      activeOption: project.activeOption,
      slots: project.slots,
      history: {
        A: { past: [], future: [] },
        B: { past: [], future: [] },
      },
    });

    if (project.snapEnabled !== undefined) {
      setSnapEnabled(project.snapEnabled);
    }
    setDatumSettings(project.datumSettings ?? getDefaultDatumSettings());
    setCompoundZoneEnabled(project.compoundZoneEnabled ?? false);
    if (project.sheetOptions) {
      setSheetOptions(project.sheetOptions);
    }
    if (project.projectInfo) {
      setProjectInfo(project.projectInfo);
    } else if (project.sheetOptions) {
      // Legacy file (title block names, no Project Info): carry its names over
      setProjectInfo((prev) => ({
        ...prev,
        projectName:
          project.sheetOptions?.projectName || prev.projectName,
        clientName:
          project.sheetOptions?.clientName || prev.clientName,
      }));
    }

    // Vendor photos travel inside the project file: replace local set.
    void vendorDbReplaceAll(project.vendorTextures ?? []).catch(() => {
      /* IndexedDB unavailable: design still loads, procedural finishes */
    });

    setPendingLoadedProject(null);
  }, [pendingLoadedProject]);

  const buildDualSheetInputs = (): {
    optionA: SheetOptionInput;
    optionB: SheetOptionInput;
  } => {
    const slotA = slots.A;
    const slotB = slots.B;
    return {
      optionA: {
        label: 'Option A',
        shortLabel: 'OPTION A',
        model: computeElevationModel(
          slotA.plotWidthFeet,
          slotA.upperFloors,
          datumSettings.plinthHeightInches
        ),
        elements: slotA.elements.filter(
          (el) => (el.side ?? 'front') === 'front'
        ),
      },
      optionB: {
        label: 'Option B',
        shortLabel: 'OPTION B',
        model: computeElevationModel(
          slotB.plotWidthFeet,
          slotB.upperFloors,
          datumSettings.plinthHeightInches
        ),
        elements: slotB.elements.filter(
          (el) => (el.side ?? 'front') === 'front'
        ),
      },
    };
  };

  const handleDownloadSheet = async () => {
    if (isExportingSheet) return;

    const { optionA, optionB } = buildDualSheetInputs();
    const spec = computeSheetExportSpec(
      sheetOptions.paperSize,
      sheetOptions.optionSelection,
      optionA,
      optionB
    );
    const sizeSlug = sheetOptions.paperSize.toLowerCase();
    const targetModel =
      sheetOptions.optionSelection === 'option-a'
        ? optionA.model
        : sheetOptions.optionSelection === 'option-b'
          ? optionB.model
          : model;
    const widthSlug = String(targetModel.plotWidthFeet).replace('.', '_');
    const codeSlug = targetModel.buildingCode.toLowerCase().replace('+', '');
    const optionSlug =
      sheetOptions.optionSelection === 'option-a'
        ? 'opt-a'
        : sheetOptions.optionSelection === 'option-b'
          ? 'opt-b'
          : 'options';
    const filename = `facade-studio-${codeSlug}-${widthSlug}ft-${optionSlug}-sheet-${sizeSlug}.png`;

    setIsExportingSheet(true);

    // Render the chosen option(s) into detached fixed-size sheet viewports at
    // spec.sharedPxPerInch so the scale is 100% independent of browser window width.
    const renderOptionOffscreenSvg = (
      slot: ElevationSlotState,
      optModel: ElevationModel
    ): SVGSVGElement | null => {
      const host = document.createElement('div');
      host.style.position = 'fixed';
      host.style.left = '-10000px';
      host.style.top = '-10000px';
      host.style.width = `${spec.logicalSvgW}px`;
      host.style.height = `${spec.logicalSvgH}px`;
      host.style.visibility = 'hidden';
      host.style.pointerEvents = 'none';
      document.body.appendChild(host);

      const root = createRoot(host);
      try {
        const noop = () => {};
        let sheetCanvasHandle: ElevationCanvasHandle | null = null;

        flushSync(() => {
          root.render(
            <ElevationCanvas
              ref={(handle) => {
                sheetCanvasHandle = handle;
              }}
              model={optModel}
              parapetStyle={slot.parapetStyle}
              elements={slot.elements.filter(
                (el) => (el.side ?? 'front') === 'front'
              )}
              floorColors={slot.floorColors}
              floorFinishes={slot.floorFinishes}
              selectedId={null}
              snapEnabled={false}
              dropPreview={null}
              fixedSize={{
                width: spec.logicalSvgW,
                height: spec.logicalSvgH,
              }}
              fixedPxPerInch={spec.sharedPxPerInch}
              projectTitle={projectInfo.projectName.trim() || 'Contemporary Facade'}
              onSelectElement={noop}
              onSelectFloor={noop}
              onUpdateElement={noop}
            />
          );
        });

        const renderedSvg =
          (sheetCanvasHandle as ElevationCanvasHandle | null)?.getSvgElement() ??
          host.querySelector('svg');
        return renderedSvg ? (renderedSvg.cloneNode(true) as SVGSVGElement) : null;
      } finally {
        root.unmount();
        if (host.parentNode) {
          host.parentNode.removeChild(host);
        }
      }
    };

    try {
      const needA = sheetOptions.optionSelection !== 'option-b';
      const needB = sheetOptions.optionSelection !== 'option-a';
      const clonedSvgA = needA
        ? renderOptionOffscreenSvg(slots.A, optionA.model)
        : null;
      const clonedSvgB = needB
        ? renderOptionOffscreenSvg(slots.B, optionB.model)
        : null;

      if ((needA && !clonedSvgA) || (needB && !clonedSvgB)) return;

      await exportPresentationSheetPng(
        { svgOptionA: clonedSvgA, svgOptionB: clonedSvgB },
        optionA,
        optionB,
        sheetOptions,
        filename,
        projectInfo
      );
      setSheetModalOpen(false);
    } finally {
      setIsExportingSheet(false);
    }
  };

  /** Print-ready A3 sheet (PDF via the browser print dialog) of the active option. */
  const handlePrintA3Sheet = () => {
    const svgEl = canvasRef.current?.getSvgElement();
    if (!svgEl) return;
    const markup = new XMLSerializer().serializeToString(svgEl);
    const { optionA, optionB } = buildDualSheetInputs();
    const spec = computeSheetExportSpec(
      'A3',
      activeOption === 'A' ? 'option-a' : 'option-b',
      optionA,
      optionB,
      Math.min(3, projectInfo.revisions.length)
    );
    setSheetModalOpen(false);
    setA3Print({ svgMarkup: markup, scaleLabel: spec.scaleLabel });
  };

  const liveSheetScaleLabel = (() => {
    if (!sheetModalOpen) return '—';
    const { optionA, optionB } = buildDualSheetInputs();
    return computeSheetExportSpec(
      sheetOptions.paperSize,
      sheetOptions.optionSelection,
      optionA,
      optionB,
      Math.min(3, projectInfo.revisions.length)
    ).scaleLabel;
  })();

  // Start drag-from-library (works identically with mouse and touch via Pointer Events)
  const handleLibraryItemPointerDown = (
    kind: ElementKind,
    event: ReactPointerEvent<HTMLButtonElement>
  ) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.preventDefault();

    const initial: LibraryDragState = {
      kind,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      clientX: event.clientX,
      clientY: event.clientY,
      isDragging: false,
      preview: null,
    };
    libraryDragRef.current = initial;
    setLibraryDrag(initial);
  };

  // Global pointer tracking for library drag-and-drop (stays smoothly bound during drag)
  useEffect(() => {
    if (!isLibraryDragActive) return;

    const handlePointerMove = (e: PointerEvent) => {
      const current = libraryDragRef.current;
      if (!current || e.pointerId !== current.pointerId) return;

      const dist = Math.hypot(
        e.clientX - current.startX,
        e.clientY - current.startY
      );
      const isDragging = current.isDragging || dist >= 6;

      let preview: Omit<FacadeElement, 'id'> | null = null;
      if (isDragging && viewMode !== '3d' && canvasRef.current) {
        const mapped = canvasRef.current.clientToElevation(e.clientX, e.clientY);
        if (mapped.insideCanvas) {
          preview = computeDropPlacement(
            current.kind,
            mapped.xInches,
            mapped.yInches,
            model,
            snapEnabled
          );
        }
      }

      const next: LibraryDragState = {
        ...current,
        clientX: e.clientX,
        clientY: e.clientY,
        isDragging,
        preview,
      };
      libraryDragRef.current = next;
      setLibraryDrag(next);
    };

    const handlePointerUp = (e: PointerEvent) => {
      const current = libraryDragRef.current;
      if (!current || e.pointerId !== current.pointerId) return;

      if (current.isDragging) {
        if (viewMode === '3d') {
          // Drop on the 3D wall: the 3D view reported the ghost placement
          // (same FacadeElement the 2D canvas would write).
          const ghost = libraryGhost3dRef.current;
          if (ghost && ghost.kind === current.kind) {
            const nextEl: FacadeElement = { ...ghost, id: createElementId() };
            updateActiveSlot((slot) => ({
              ...slot,
              activeSide: nextEl.side ?? slot.activeSide,
              cornerSide:
                nextEl.side === 'left' || nextEl.side === 'right'
                  ? nextEl.side
                  : slot.cornerSide,
              elements: [...slot.elements, nextEl],
            }));
            setSelectedId(nextEl.id);
          }
          libraryGhost3dRef.current = null;
        } else if (canvasRef.current) {
          const mapped = canvasRef.current.clientToElevation(
            e.clientX,
            e.clientY
          );
          if (mapped.insideCanvas) {
            const placed = computeDropPlacement(
              current.kind,
              mapped.xInches,
              mapped.yInches,
              model,
              snapEnabled
            );
            const nextEl: FacadeElement = {
              ...placed,
              side: activeSide,
              id: createElementId(),
            };
            updateActiveSlot((slot) => ({
              ...slot,
              elements: [...slot.elements, nextEl],
            }));
            setSelectedId(nextEl.id);
          }
        }
      } else if (viewMode === '3d') {
        // Click in 3D arms click-to-place: next click on the wall places it.
        setArmedKind3d(current.kind);
      } else {
        // Quick click / tap on library tile places the element cleanly on the canvas
        const placed = computeQuickPlacement(
          current.kind,
          model,
          activeElements.length,
          snapEnabled
        );
        const nextEl: FacadeElement = {
          ...placed,
          side: activeSide,
          id: createElementId(),
        };
        updateActiveSlot((slot) => ({
          ...slot,
          elements: [...slot.elements, nextEl],
        }));
        setSelectedId(nextEl.id);
      }

      libraryDragRef.current = null;
      setLibraryDrag(null);
    };

    const handleCancel = () => {
      libraryDragRef.current = null;
      setLibraryDrag(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handleCancel);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handleCancel);
    };
  }, [isLibraryDragActive, model, snapEnabled, activeElements.length, activeSide, updateActiveSlot, viewMode]);

  // Keyboard shortcuts: Ctrl+Z (Undo), Ctrl+Y / Ctrl+Shift+Z (Redo),
  // Delete/Backspace, Cmd/Ctrl+D, Arrow nudging, Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (projectLoadError !== null) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setProjectLoadError(null);
        }
        return;
      }

      if (
        confirmNewOpen ||
        confirmCopyOpen ||
        pendingPresetId !== null ||
        pendingUserPresetId !== null ||
        pendingSnapshotId !== null ||
        sheetModalOpen ||
        fourSideSheetOpen ||
        boqModalOpen ||
        presentationOpen ||
        estimateOpen ||
        colourSchemeOpen ||
        pendingLoadedProject !== null
      ) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTextField =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        Boolean(target?.isContentEditable);
      const isEditingControl =
        isTextField || target instanceof HTMLSelectElement;

      const keyLower = e.key.toLowerCase();

      // Undo (Ctrl+Z / Cmd+Z) and Redo (Ctrl+Y / Cmd+Y / Ctrl+Shift+Z / Cmd+Shift+Z)
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !isTextField) {
        if (keyLower === 'z' && !e.shiftKey) {
          e.preventDefault();
          handleUndo();
          return;
        }
        if (keyLower === 'y' || (keyLower === 'z' && e.shiftKey)) {
          e.preventDefault();
          handleRedo();
          return;
        }
      }

      if (e.key === 'Escape') {
        if (libraryDragRef.current) {
          libraryDragRef.current = null;
          setLibraryDrag(null);
          return;
        }
        if (!isEditingControl && selectedId) {
          setSelectedId(null);
        }
        return;
      }

      if (isEditingControl || selectedIds.length === 0) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteSelected();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && keyLower === 'd') {
        e.preventDefault();
        if (selectedIds.length > 1) {
          handleDuplicateSelected();
        } else if (selectedId) {
          handleDuplicateElement(selectedId);
        }
        return;
      }

      if (
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown'
      ) {
        e.preventDefault();
        // Exact 1" nudge per press; Shift = 6" (one snap grid).
        const step = e.shiftKey ? 6 : 1;
        const dx =
          e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy =
          e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0;
        handleNudgeSelected(dx, dy);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    confirmNewOpen,
    confirmCopyOpen,
    pendingPresetId,
    pendingUserPresetId,
    pendingSnapshotId,
    sheetModalOpen,
    fourSideSheetOpen,
    boqModalOpen,
    presentationOpen,
    estimateOpen,
    colourSchemeOpen,
    pendingLoadedProject,
    projectLoadError,
    selectedId,
    selectedIds,
    snapEnabled,
    model,
    handleUndo,
    handleRedo,
    handleDeleteSelected,
    handleDuplicateSelected,
    handleDuplicateElement,
    handleNudgeSelected,
  ]);

  // Toolbar action definitions (shared by the inline groups and the
  // "More" overflow menu, so both always offer exactly the same actions).
  const clientActions: ToolbarAction[] = [
    {
      key: 'client-pack',
      label: 'Client Pack',
      fullLabel: 'Client Money Pack (Presentation + Estimate + BOQ)',
      icon: Presentation,
      onClick: handleOpenClientPack,
    },
    {
      key: 'boq',
      label: 'BOQ',
      fullLabel: 'Schedule / BOQ',
      icon: ClipboardList,
      onClick: () => setBoqModalOpen(true),
    },
    {
      key: 'presentation',
      label: 'Present',
      fullLabel: 'Client Presentation',
      icon: Presentation,
      onClick: handleOpenPresentation,
    },
    {
      key: 'detailing',
      label: 'Detailing Sheet',
      fullLabel: 'Detailing Sheet Composer',
      icon: Ruler,
      onClick: () => setDetailingOpen(true),
    },
    {
      key: 'estimate',
      label: 'Estimate',
      fullLabel: 'Estimate',
      icon: Calculator,
      onClick: () => setEstimateOpen(true),
    },
    {
      key: 'colours',
      label: 'Colours',
      fullLabel: 'Colour Scheme',
      icon: Palette,
      onClick: () => setColourSchemeOpen(true),
    },
  ];
  const viewActions: ToolbarAction[] = [
    {
      key: '3d',
      label: '3D Preview',
      fullLabel: 'Toggle 3D preview',
      icon: Box,
      onClick: () => setViewMode((v) => (v === '3d' ? '2d' : '3d')),
      active: viewMode === '3d',
      pressed: viewMode === '3d',
    },
    {
      key: 'snap',
      label: `Snap 6": ${snapEnabled ? 'On' : 'Off'}`,
      fullLabel: 'Snap 6 inches',
      icon: Grid3X3,
      onClick: () => setSnapEnabled((v) => !v),
      active: snapEnabled,
      pressed: snapEnabled,
    },
    {
      key: 'compound',
      label: `Compound: ${compoundZoneEnabled ? 'On' : 'Off'}`,
      fullLabel: 'Compound Zone',
      icon: Fence,
      onClick: () => setCompoundZoneEnabled((v) => !v),
      active: compoundZoneEnabled,
      pressed: compoundZoneEnabled,
    },
    {
      key: 'reference',
      label: 'Reference',
      fullLabel: 'Add reference image',
      icon: ImagePlus,
      onClick: handleOpenReferenceImagePicker,
    },
  ];

  return (
    <div className="min-h-screen lg:h-screen w-full max-w-full overflow-x-hidden lg:overflow-hidden flex flex-col bg-[#F4F5F7] text-slate-900">
      {/* Top Application Bar — grouped toolbar (File / Edit / Export / Client & Money / View).
          One row on desktop: at 1840px+ all five groups are inline; below
          that Client & Money and View move into the "More" overflow menu. */}
      <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-3 sm:px-4 flex items-center gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className="shrink-0 text-[#1D4ED8]"
          >
            <rect
              x="3.5"
              y="2.5"
              width="13"
              height="14.5"
              stroke="currentColor"
              strokeWidth="1.6"
            />
            <line
              x1="3.5"
              y1="7.5"
              x2="16.5"
              y2="7.5"
              stroke="currentColor"
              strokeWidth="1.4"
            />
            <line
              x1="3.5"
              y1="12.5"
              x2="16.5"
              y2="12.5"
              stroke="currentColor"
              strokeWidth="1.4"
            />
            <line
              x1="1"
              y1="17"
              x2="19"
              y2="17"
              stroke="#111827"
              strokeWidth="1.8"
            />
          </svg>
          <span className="text-sm sm:text-base font-semibold tracking-tight text-slate-900 whitespace-nowrap">
            Facade Studio
          </span>
          <span data-build="2026-12-14-sides" title="Build 14 Dec — Left/Right side optimisation" className="text-[10px] font-medium text-slate-400 whitespace-nowrap">
            v14.19
          </span>
          <span className="hidden lg:flex items-center pl-3 ml-1 border-l border-slate-200">
            <ZeeshanWordmark size="sm" />
          </span>
        </div>


        {/* Grouped toolbar */}
        <nav
          aria-label="Main toolbar"
          className="flex-1 min-w-0 flex items-stretch gap-1 overflow-x-auto"
        >
          <ToolbarGroup label="File">
            <TbButton
              label="New"
              fullLabel="New elevation"
              icon={FilePlus2}
              onClick={() => setConfirmNewOpen(true)}
            />
            <TbButton
              label="Save"
              fullLabel="Save Project"
              icon={Save}
              onClick={handleSaveProject}
            />
            <TbButton
              label="Load"
              fullLabel="Load Project"
              icon={FolderOpen}
              onClick={handleOpenLoadProjectPicker}
            />
          </ToolbarGroup>

          <ToolbarDivider />

          <ToolbarGroup label="Edit">
            <TbButton
              label="Undo"
              fullLabel="Undo (Ctrl+Z)"
              icon={Undo2}
              onClick={handleUndo}
              disabled={!canUndo}
            />
            <TbButton
              label="Redo"
              fullLabel="Redo (Ctrl+Y)"
              icon={Redo2}
              onClick={handleRedo}
              disabled={!canRedo}
            />
            <div
              className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5 shrink-0"
              role="group"
              aria-label="Elevation option slots"
            >
              {OPTION_SLOTS.map((opt) => {
                const isActive = activeOption === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleSwitchOption(opt)}
                    aria-pressed={isActive}
                    className={`h-7 px-2.5 rounded text-[11px] font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                      isActive
                        ? 'bg-white text-[#1D4ED8] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Opt {opt}
                  </button>
                );
              })}
            </div>
            <TbButton
              label={
                copiedTarget
                  ? `Copied to Opt ${copiedTarget}`
                  : `Copy to Opt ${otherOption}`
              }
              fullLabel="Copy to the other option"
              icon={copiedTarget ? Check : Copy}
              onClick={handleRequestCopyToOtherOption}
              active={copiedTarget !== null}
            />
          </ToolbarGroup>

          <ToolbarDivider />

          <ToolbarGroup label="Export">
            <TbButton
              label="DXF"
              fullLabel="Download DXF"
              icon={Download}
              onClick={handleDownloadDxf}
            />
            <TbButton
              label="SVG"
              fullLabel="Download SVG"
              icon={Download}
              onClick={handleDownloadSvg}
            />
            <TbButton
              label="PNG"
              fullLabel="Download PNG"
              icon={Download}
              onClick={handleDownloadPng}
              disabled={isExportingPng}
              primary
            />
            <TbButton
              label="GLB"
              fullLabel="Download GLB for Twinmotion"
              icon={Box}
              onClick={handleDownloadGlb}
              disabled={isExportingGlb}
            />
            <TbButton
              label="SKP"
              fullLabel="Download for SketchUp Free (.skp)"
              icon={Box}
              onClick={handleDownloadSkp}
              disabled={isExportingSkp}
            />
            <TbButton
              label="Sheet"
              fullLabel="Sheet export"
              icon={FileText}
              onClick={() => setSheetModalOpen(true)}
            />
            <TbButton
              label="4-Side"
              fullLabel="4-Side Elevation & Floor Plan Sheet"
              icon={Grid2X2}
              onClick={() => setFourSideSheetOpen(true)}
            />
          </ToolbarGroup>

          <ToolbarDivider className="hidden min-[1840px]:block" />

          <div className="hidden min-[1840px]:flex items-stretch gap-1 shrink-0">
            <ToolbarGroup label={'Client & Money'}>
              {clientActions.map((action) => (
                <TbButton
                  key={action.key}
                  label={action.label}
                  fullLabel={action.fullLabel}
                  icon={action.icon}
                  onClick={action.onClick}
                />
              ))}
            </ToolbarGroup>
          </div>

          <div className="hidden min-[1840px]:flex items-stretch gap-1 shrink-0">
            <ToolbarGroup label="View">
              {viewActions.map((action) => (
                <TbButton
                  key={action.key}
                  label={action.label}
                  fullLabel={action.fullLabel}
                  icon={action.icon}
                  onClick={action.onClick}
                  active={action.active}
                  pressed={action.pressed}
                />
              ))}
            </ToolbarGroup>
          </div>
        </nav>

        {/* Overflow menu (below 1840px): Client & Money + View groups */}
        <div className="relative shrink-0 min-[1840px]:hidden">
          <button
            type="button"
            onClick={() => setMoreMenuOpen((v) => !v)}
            aria-expanded={moreMenuOpen}
            aria-haspopup="menu"
            aria-label="More toolbar options"
            className="h-8 px-2.5 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            <MoreHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>More</span>
          </button>
          {moreMenuOpen && (
            <>
              <button
                type="button"
                aria-label="Close menu"
                tabIndex={-1}
                onClick={() => setMoreMenuOpen(false)}
                className="fixed inset-0 z-40 cursor-default"
              />
              <div
                role="menu"
                aria-label="More toolbar options"
                className="absolute right-0 top-full mt-1 z-50 w-60 rounded-md border border-slate-200 bg-white shadow-lg py-1"
              >
                <div className="px-3 pt-1.5 pb-1 text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                  Client &amp; Money
                </div>
                {clientActions.map((action) => (
                  <button
                    key={action.key}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      action.onClick();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D4ED8]"
                  >
                    <action.icon
                      className="w-3.5 h-3.5 shrink-0 text-slate-500"
                      aria-hidden="true"
                    />
                    <span>{action.fullLabel}</span>
                  </button>
                ))}
                <div className="px-3 pt-2 pb-1 text-[9px] font-semibold uppercase tracking-wider text-slate-400 border-t border-slate-100 mt-1">
                  View
                </div>
                {viewActions.map((action) => (
                  <button
                    key={action.key}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      action.onClick();
                    }}
                    className={`w-full flex items-center gap-2 px-3 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D4ED8] ${
                      action.active
                        ? 'text-[#1D4ED8] bg-[#EFF6FF]'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <action.icon
                      className="w-3.5 h-3.5 shrink-0 text-slate-500"
                      aria-hidden="true"
                    />
                    <span>{action.label}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </header>

      {/* Main Workspace: Laptop-first multi-column split, single-column stack on phones */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 min-w-0">
        {/* Center Elevation Canvas (first on narrow screens so drawing is immediately visible) */}
        <main className="order-1 lg:order-2 flex-none lg:flex-1 min-w-0 min-h-0 h-[60dvh] sm:h-[62dvh] lg:h-auto overflow-hidden p-3 sm:p-5 lg:p-6 flex flex-col gap-2.5">
          <input
            ref={refImageInputRef}
            type="file"
            accept="image/*"
            onChange={handleReferenceImageFileChange}
            className="sr-only"
            aria-label="Choose reference plan image"
          />

          <input
            ref={projectFileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleProjectFileChange}
            className="sr-only"
            aria-label="Load saved Facade Studio project JSON"
          />

          {/* Two-side design tabs: Front | Left Side | Right Side */}
          <div
            className="flex items-center gap-1.5 flex-wrap"
            role="tablist"
            aria-label="Elevation side"
          >
            {(
              [
                ['front', 'Front Elevation'],
                ['left', 'Left Side'],
                ['right', 'Right Side'],
                ['rear', 'Rear Elevation'],
              ] as Array<[FacadeSide, string]>
            ).map(([side, label]) => {
              const isActive = activeSide === side;
              return (
                <button
                  key={side}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-side-tab={side}
                  onClick={() => handleSwitchSide(side)}
                  className={`h-8 px-3 rounded-md border text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                    isActive
                      ? 'border-transparent bg-[#1D4ED8] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {label}
                  <span className={isActive ? 'text-blue-100' : 'text-slate-400'}>
                    {' '}· {formatFeetToFeetInches(sideWidthsFeet[side])} · {sideCounts[side]}
                  </span>
                  {(side === 'left' || side === 'right') && cornerSide === side && (
                    <span className={isActive ? 'text-blue-100' : 'text-[#1D4ED8]'}>
                      {' '}· 3D corner
                    </span>
                  )}
                </button>
              );
            })}
            <span className="text-[11px] text-slate-500">
              {activeSide === 'front'
                ? 'Designing the front. Full building: Front + Left + Right + Rear in 3D.'
                : activeSide === 'rear'
                  ? 'Designing the rear as seen from outside. Width stays synced with Front.'
                  : `Designing the ${activeSide} side as seen from outside (${activeSide === 'left' ? 'right' : 'left'} edge = front corner). 3D Corner combines Front + ${cornerSide === 'left' ? 'Left' : 'Right'} Side.`}
            </span>
          </div>

          <div className="relative flex-1 min-h-0 flex flex-col">
            <ElevationCanvas
              ref={canvasRef}
              side={activeSide}
              model={model}
              parapetStyle={parapetStyle}
              elements={activeElements}
              floorColors={floorColors}
              floorFinishes={floorFinishes}
              selectedId={selectedId}
              selectedIds={selectedIds}
              snapEnabled={snapEnabled}
              projectTitle={projectInfo.projectName.trim() || 'Contemporary Facade'}
              hiddenLayers={hiddenLayers}
              lockedLayers={lockedLayers}
              measureMode={measureMode}
              measurePoints={measurePoints}
              onMeasurePoint={handleMeasurePoint}
              datumSettings={datumSettings}
              compoundZoneEnabled={compoundZoneEnabled}
              dropPreview={libraryDrag?.isDragging ? libraryDrag.preview : null}
              isDraggingRoofElement={Boolean(
                libraryDrag?.isDragging && isRoofElementKind(libraryDrag.kind)
              )}
              isDraggingCompoundElement={Boolean(
                libraryDrag?.isDragging && isCompoundElementKind(libraryDrag.kind)
              )}
              onSelectElement={handleCanvasSelect}
              onSelectFloor={setActiveFloorIndex}
              onBeginHistoryBatch={handleBeginHistoryBatch}
              onUpdateElement={handleUpdateElement}
            />
            {viewMode === '3d' && (
              <React.Suspense
                fallback={
                  <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#EDF0F3] text-sm font-medium text-slate-600" role="status">
                    Loading 3D view…
                  </div>
                }
              >
              <ThreeDPreview
                model={frontModel}
                elements={elements}
                activeSide={activeSide}
                cornerSide={cornerSide}
                sideWidthsFeet={sideWidthsFeet}
                floorColors={floorColors}
                floorFinishes={floorFinishes}
                parapetStyle={parapetStyle}
                onClose={() => { setViewMode('2d'); setArmedKind3d(null); }}
                selectedId={selectedId}
                onSelectElement={(id) => {
                  if (id) {
                    const el = elements.find((o) => o.id === id);
                    const elSide = el?.side ?? 'front';
                    if (el && elSide !== activeSide) {
                      updateActiveSlot(
                        (slot) => ({
                          ...slot,
                          activeSide: elSide,
                          cornerSide:
                            elSide === 'left' || elSide === 'right'
                              ? elSide
                              : slot.cornerSide,
                        }),
                        { skipHistory: true }
                      );
                    }
                  }
                  handleCanvasSelect(id);
                }}
                onMoveElement={(id, xInches, yInches) =>
                  handleUpdateElement(id, { xInches, yInches })
                }
                onUpdateElement={handleUpdateElement}
                onBeginHistoryBatch={handleBeginHistoryBatch}
                libraryDrag={
                  libraryDrag?.isDragging
                    ? {
                        kind: libraryDrag.kind,
                        clientX: libraryDrag.clientX,
                        clientY: libraryDrag.clientY,
                      }
                    : null
                }
                onLibraryGhost={handleLibraryGhost3d}
                armedKind={armedKind3d}
                onPlaceElement={(placement) => {
                  const nextEl: FacadeElement = {
                    ...placement,
                    id: createElementId(),
                  };
                  updateActiveSlot((slot) => ({
                    ...slot,
                    activeSide: nextEl.side ?? slot.activeSide,
                    cornerSide:
                      nextEl.side === 'left' || nextEl.side === 'right'
                        ? nextEl.side
                        : slot.cornerSide,
                    elements: [...slot.elements, nextEl],
                  }));
                  setSelectedId(nextEl.id);
                  setArmedKind3d(null);
                }}
                onCancelArm={() => setArmedKind3d(null)}
                glbFileName={glbFileName}
                glbExportRequest={glbExportRequest}
                onGlbExported={() => setIsExportingGlb(false)}
                skpFileName={skpFileName}
                skpExportRequest={skpExportRequest}
                onSkpExported={() => setIsExportingSkp(false)}
              />
              </React.Suspense>
            )}
          </div>
        </main>

        {/* Right-Hand Inspector: multi-select panel when 2+ selected, single panel otherwise */}
        {selectedIds.length > 1 && (
          <div className="order-2 lg:order-3 flex lg:h-full">
            <MultiInspectorPanel
              elements={selectedElements}
              model={model}
              onNudge={handleNudgeSelected}
              onDuplicateAll={handleDuplicateSelected}
              onDeleteAll={handleDeleteSelected}
              onClear={() => setSelectedIds([])}
            />
          </div>
        )}
        {selectedIds.length <= 1 && selectedElement && (() => {
          const selectedIndex = elements.findIndex(
            (el) => el.id === selectedElement.id
          );
          const canBringForward =
            selectedIndex >= 0 && selectedIndex < elements.length - 1;
          const canSendBackward = selectedIndex > 0;
          return (
            <div className="order-2 lg:order-3 flex lg:h-full">
              <InspectorPanel
                element={selectedElement}
                model={model}
                canBringForward={canBringForward}
                canSendBackward={canSendBackward}
                onUpdate={handleUpdateElement}
                onMirror={handleMirrorElement}
                onCopyUp={handleCopyUpElement}
                onArray={handleArrayElement}
                onBringForward={handleBringForwardElement}
                onSendBackward={handleSendBackwardElement}
                onDuplicate={handleDuplicateElement}
                onDelete={handleDeleteElement}
                onClose={() => setSelectedId(null)}
              />
            </div>
          );
        })()}

        {/* Left Panel: accordion — Presets, Element Library, Layers, ... */}
        <div className="order-3 lg:order-1 flex lg:h-full flex-col overflow-y-auto">
          <ControlPanel
            plotWidthFeet={plotWidthFeet}
            sideLabel={
              activeSide === 'front'
                ? 'Front'
                : activeSide === 'left'
                  ? 'Left Side'
                  : activeSide === 'right'
                    ? 'Right Side'
                    : 'Rear'
            }
            onPlotWidthChange={handlePlotWidthChange}
            upperFloors={upperFloors}
            onUpperFloorsChange={handleUpperFloorsChange}
            parapetStyle={parapetStyle}
            onParapetStyleChange={handleParapetStyleChange}
            model={model}
            floorColors={floorColors}
            floorFinishes={floorFinishes}
            activeFloorIndex={activeFloorIndex}
            onSelectFloor={setActiveFloorIndex}
            onFloorColorChange={handleFloorColorChange}
            onFloorFinishChange={handleFloorFinishChange}
            onFloorMaterialChange={handleFloorMaterialChange}
            onLibraryItemPointerDown={handleLibraryItemPointerDown}
            activeDragKind={libraryDrag?.isDragging ? libraryDrag.kind : null}
            onSelectPreset={handleRequestPreset}
            userPresets={userPresets}
            onSaveUserPreset={handleSaveUserPreset}
            onApplyUserPreset={handleRequestUserPreset}
            onDeleteUserPreset={(id) => setUserPresets(deleteUserPreset(id))}
            snapshots={snapshots}
            onSaveSnapshot={handleSaveSnapshot}
            onRestoreSnapshot={handleRequestSnapshotRestore}
            onDeleteSnapshot={(id) => setSnapshots(deleteSnapshot(id))}
            datumSettings={datumSettings}
            onDatumSettingsChange={handleDatumSettingsChange}
            compoundZoneEnabled={compoundZoneEnabled}
            onCompoundZoneChange={setCompoundZoneEnabled}
            elements={activeElements}
            hiddenLayers={hiddenLayers}
            lockedLayers={lockedLayers}
            onToggleHiddenLayer={toggleHiddenLayer}
            onToggleLockedLayer={toggleLockedLayer}
            measureMode={measureMode}
            onToggleMeasure={() => {
              setMeasureMode((v) => !v);
              setMeasurePoints([]);
            }}
            measurePoints={measurePoints}
            onClearMeasure={() => setMeasurePoints([])}
            projectInfo={projectInfo}
            onProjectInfoChange={setProjectInfo}
          />
        </div>
      </div>

      {/* Floating drag ghost while pointer is outside the elevation canvas */}
      {libraryDrag?.isDragging && !libraryDrag.preview && (
        <div
          className="fixed z-50 pointer-events-none bg-white border border-[#1D4ED8] rounded-md shadow-md px-3 py-2 flex items-center gap-2.5"
          style={{
            left: `${libraryDrag.clientX}px`,
            top: `${libraryDrag.clientY}px`,
            transform: 'translate(-50%, -115%)',
          }}
        >
          <ElementThumbnail kind={libraryDrag.kind} />
          <div>
            <div className="text-xs font-semibold text-slate-900 leading-tight whitespace-nowrap">
              {getElementDefinition(libraryDrag.kind).name}
            </div>
            <div className="font-mono tabular-nums text-[10.5px] text-slate-500 whitespace-nowrap">
              {getElementDefinition(libraryDrag.kind).sizeSummary}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation dialog before clearing the current option slot to a blank G+1 elevation */}
      <ConfirmModal
        open={confirmNewOpen}
        title={`Reset Opt ${activeOption} to a new elevation?`}
        description={`This will clear all placed elements, floor wall colours, and finishes in Opt ${activeOption} and reset it to the default G+1 (23'-0") blank elevation.`}
        confirmLabel="Start new elevation"
        onConfirm={handleConfirmNewElevation}
        onCancel={() => setConfirmNewOpen(false)}
      />

      {/* Confirmation dialog before replacing existing placed elements in the other option slot */}
      <ConfirmModal
        open={confirmCopyOpen}
        title={`Copy Opt ${activeOption} to Opt ${otherOption}?`}
        description={`Opt ${otherOption} already has ${otherSlot.elements.length} placed ${otherSlot.elements.length === 1 ? 'element' : 'elements'}. Copying will replace Opt ${otherOption} with the current Opt ${activeOption} elevation.`}
        confirmLabel={`Copy to Opt ${otherOption}`}
        onConfirm={performCopyToOtherOption}
        onCancel={() => setConfirmCopyOpen(false)}
      />

      {/* Confirmation dialog before replacing existing placed elements with a preset */}
      <ConfirmModal
        open={pendingPresetMeta !== null}
        title={
          pendingPresetMeta
            ? `Load ${pendingPresetMeta.name} preset?`
            : 'Load starter preset?'
        }
        description={
          pendingPresetMeta
            ? `This will replace your current Opt ${activeOption} elevation, floor wall colours, finishes, and placed elements with the ${pendingPresetMeta.name} starter preset.`
            : ''
        }
        confirmLabel="Load preset"
        onConfirm={() => {
          if (pendingPresetId) {
            applyStarterPreset(pendingPresetId);
          }
        }}
        onCancel={() => setPendingPresetId(null)}
      />

      {/* Confirmation dialog before replacing the current elevation with a saved user preset */}
      <ConfirmModal
        open={pendingUserPreset !== null}
        title={
          pendingUserPreset
            ? `Load preset "${pendingUserPreset.name}"?`
            : 'Load saved preset?'
        }
        description={
          pendingUserPreset
            ? `This will replace your current Opt ${activeOption} elevation, floor wall colours, finishes, and placed elements with your saved preset "${pendingUserPreset.name}".`
            : ''
        }
        confirmLabel="Load preset"
        onConfirm={() => {
          if (pendingUserPreset) {
            applySlotState(pendingUserPreset.slot);
          }
          setPendingUserPresetId(null);
        }}
        onCancel={() => setPendingUserPresetId(null)}
      />

      {/* Confirmation dialog before restoring a snapshot over the current option */}
      <ConfirmModal
        open={pendingSnapshot !== null}
        title={
          pendingSnapshot
            ? `Restore snapshot "${pendingSnapshot.name}"?`
            : 'Restore snapshot?'
        }
        description={
          pendingSnapshot
            ? `This will replace your current Opt ${activeOption} elevation with the snapshot "${pendingSnapshot.name}" (G+${pendingSnapshot.slot.upperFloors}, ${pendingSnapshot.slot.elements.length} ${pendingSnapshot.slot.elements.length === 1 ? 'element' : 'elements'}). Your current work in this option will be lost.`
            : ''
        }
        confirmLabel="Restore snapshot"
        onConfirm={() => {
          if (pendingSnapshot) {
            applySlotState(pendingSnapshot.slot);
          }
          setPendingSnapshotId(null);
        }}
        onCancel={() => setPendingSnapshotId(null)}
      />

      {/* Confirmation dialog before replacing the entire workspace with a loaded .json project */}
      <ConfirmModal
        open={pendingLoadedProject !== null}
        title={
          pendingLoadedProject
            ? `Load project "${pendingLoadedProject.fileName}"?`
            : 'Load saved project?'
        }
        description={
          pendingLoadedProject
            ? (() => {
                const slotA = pendingLoadedProject.project.slots.A;
                const slotB = pendingLoadedProject.project.slots.B;
                const countA = slotA.elements.length;
                const countB = slotB.elements.length;
                return `This will replace your current canvas state (both Option A and Option B elevations, floors, finishes, and placed elements). File contains Option A: G+${slotA.upperFloors}, ${formatFeetToFeetInches(slotA.plotWidthFeet)} (${countA} ${countA === 1 ? 'element' : 'elements'}) and Option B: G+${slotB.upperFloors}, ${formatFeetToFeetInches(slotB.plotWidthFeet)} (${countB} ${countB === 1 ? 'element' : 'elements'}).`;
              })()
            : ''
        }
        confirmLabel="Load project"
        onConfirm={handleConfirmLoadProject}
        onCancel={() => setPendingLoadedProject(null)}
      />

      {/* Error dialog when a selected project file cannot be parsed or validated */}
      {projectLoadError && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="project-load-error-title"
          aria-describedby="project-load-error-desc"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) {
              setProjectLoadError(null);
            }
          }}
        >
          <div className="w-full max-w-sm rounded-lg bg-white border border-slate-200 shadow-lg p-5">
            <h2
              id="project-load-error-title"
              className="text-base font-semibold text-slate-900"
            >
              Unable to load project
            </h2>
            <p
              id="project-load-error-desc"
              className="mt-2 text-sm leading-relaxed text-slate-600"
            >
              {projectLoadError}
            </p>
            <div className="mt-5 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setProjectLoadError(null)}
                className="h-9 px-4 rounded-md bg-[#1D4ED8] text-xs font-medium text-white hover:bg-[#1E40AF] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Presentation sheet export panel (A4 / A3 landscape framed PNG + print-ready A3 sheet) */}
      <SheetExportModal
        open={sheetModalOpen}
        options={sheetOptions}
        projectInfo={projectInfo}
        onProjectInfoChange={setProjectInfo}
        scaleLabel={liveSheetScaleLabel}
        isExporting={isExportingSheet}
        onChange={setSheetOptions}
        onDownload={handleDownloadSheet}
        onPrintA3={handlePrintA3Sheet}
        onClose={() => setSheetModalOpen(false)}
      />

      {/* 4-Side Elevation & Elevation + Floor Plan Presentation Composer */}
      <FourSideSheetModal
        open={fourSideSheetOpen}
        sideWidthsFeet={sideWidthsFeet}
        upperFloors={upperFloors}
        parapetStyle={parapetStyle}
        floorColors={floorColors}
        floorFinishes={floorFinishes}
        elements={elements}
        datumSettings={datumSettings}
        projectInfo={projectInfo}
        onClose={() => setFourSideSheetOpen(false)}
      />

      {/* Element Schedule & Bill of Quantities (BOQ) modal with CSV export */}
      <BoqModal
        open={boqModalOpen}
        optionId={activeOption}
        model={frontModel}
        elements={elements}
        projectInfo={projectInfo}
        onClose={() => setBoqModalOpen(false)}
      />

      {/* Client Presentation sheet (print / save as PDF) */}
      <ClientPresentationModal
        open={presentationOpen}
        optionId={activeOption}
        model={model}
        side={activeSide}
        elements={elements}
        parapetStyle={parapetStyle}
        elevationImageUrl={presentationImageUrl}
        projectName={sheetOptions.projectName}
        projectInfo={projectInfo}
        onClose={() => setPresentationOpen(false)}
      />

      {/* Client Money Pack: presentation + estimate + BOQ, WhatsApp share */}
      <ClientMoneyPackModal
        open={clientPackOpen}
        optionId={activeOption}
        model={model}
        side={activeSide}
        elements={elements}
        elevationImageUrl={presentationImageUrl}
        projectName={sheetOptions.projectName}
        projectInfo={projectInfo}
        onClose={() => setClientPackOpen(false)}
      />

      {/* Estimate with Rates */}
      <EstimateModal
        open={estimateOpen}
        optionId={activeOption}
        model={frontModel}
        elements={elements}
        projectInfo={projectInfo}
        onClose={() => setEstimateOpen(false)}
      />

      {/* Colour Scheme Generator (3-colour rule) */}
      <ColourSchemeModal
        open={colourSchemeOpen}
        baseHex={floorColors[activeFloorIndex] ?? '#FFFFFF'}
        onApply={handleApplyColourScheme}
        onClose={() => setColourSchemeOpen(false)}
      />

      {/* Print-ready A3 sheet (rendered only while printing; hidden on screen) */}
      {a3Print && (
        <A3PrintSheet
          projectInfo={projectInfo}
          model={model}
          optionId={activeOption}
          scaleLabel={a3Print.scaleLabel}
          drawingTitle={sheetOptions.drawingTitle}
          elevationSvgMarkup={a3Print.svgMarkup}
        />
      )}

      {/* Detailing Sheet Composer (full-screen; design state untouched) */}
      {detailingOpen && (
        <React.Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-white text-sm font-medium text-slate-600" role="status">
              Loading detailing sheet…
            </div>
          }
        >
        <DetailingSheetComposer
          model={frontModel}
          elements={elements}
          floorColors={floorColors}
          floorFinishes={floorFinishes}
          parapetStyle={parapetStyle}
          datumSettings={datumSettings}
          projectInfo={projectInfo}
          activeSide={activeSide}
          cornerSide={cornerSide}
          sideWidthsFeet={sideWidthsFeet}
          onClose={() => setDetailingOpen(false)}
        />
        </React.Suspense>
      )}

      {/* Floating reference floor-plan image pin (visual aid only, excluded from PNG export) */}
      {referenceImage && (
        <ReferenceImagePanel
          imageUrl={referenceImage.url}
          fileName={referenceImage.name}
          onClose={handleCloseReferenceImage}
        />
      )}
    </div>
  );
}
