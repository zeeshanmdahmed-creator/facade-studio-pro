import {
  Box,
  ChevronDown,
  Calculator,
  Camera,
  Check,
  ClipboardList,
  Copy,
  Download,
  Fence,
  FilePlus2,
  FileText,
  FolderOpen,
  Columns2,
  Grid2X2,
  Grid3X3,
  ImagePlus,
  Info,
  Layers,
  Shapes,
  Palette,
  Presentation,
  Redo2,
  Ruler,
  Save,
  Undo2,
  Command,
  History,
  LayoutTemplate,
  Share2,
  Wallet,
  Sigma,
  PanelLeft,
  PanelRight,
  Keyboard,
  Maximize,
  Minimize,
  Magnet,
  MousePointer2,
  Moon,
  Sun,
  Tag,
  Sparkles,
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
import FacadeLogo from './components/FacadeLogo';
import { LicencesModal } from './components/LicencesModal';
import { FormulaPanel } from './components/FormulaPanel';
import { FormulaState, loadFormulaState, saveFormulaState, windowFamily } from './lib/formulaEngine';
import { detectDeviceTier } from './lib/deviceTier';
import { loadEstimateRates, saveEstimateRates } from './lib/estimate';
import { ELEMENT_CATEGORY_BY_KIND as FORMULA_CAT } from './lib/elements';
import { ClientPresentationModal } from './components/ClientPresentationModal';
import { ClientMoneyPackModal } from './components/ClientMoneyPackModal';
import { ColourSchemeModal } from './components/ColourSchemeModal';
import { EstimateModal } from './components/EstimateModal';
import { ConfirmModal } from './components/ConfirmModal';
import { ControlPanel } from './components/ControlPanel';
import { DrawPlotEditor } from './components/DrawPlotEditor';
import { A3PrintSheet } from './components/A3PrintSheet';
// Phone speed: the Three.js 3D view (and detailing composer that embeds
// it) load lazily — 2D design opens without the 3D bundle.
const ThreeDPreview = React.lazy(() =>
  import('./components/ThreeDPreview').then((m) => ({ default: m.ThreeDPreview }))
);
const ArchViewport3D = React.lazy(() =>
  import('./components/ArchViewport3D').then((m) => ({ default: m.ArchViewport3D }))
);
const DetailingSheetComposer = React.lazy(() =>
  import('./components/DetailingSheetComposer').then((m) => ({
    default: m.DetailingSheetComposer,
  }))
);
import { showExportToast } from './lib/exportToast';
import { ZeeshanWordmark } from './components/ZeeshanWordmark';
import {
  ElevationCanvas,
  ElevationCanvasHandle,
} from './components/ElevationCanvas';
import { ElementThumbnail } from './components/ElementDrawing';
import { InspectorPanel, MultiInspectorPanel } from './components/InspectorPanel';
import { CompareSliderModal } from './components/CompareSliderModal';
import { LayerId, getElementLayer, isLayerLocked } from './lib/layers';
import { ReferenceImagePanel } from './components/ReferenceImagePanel';
import { SheetExportModal } from './components/SheetExportModal';
import { FourSideSheetModal } from './components/FourSideSheetModal';
import { OrthoRenderSheetModal } from './components/OrthoRenderSheetModal';
import { CadSelectionToolbar } from './components/CadSelectionToolbar';
import { alignElements, distributeElements, expandGroupSelection, matchElementSize, reorderZ, stackToFloors } from './lib/cadTools';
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
  BuildingGeometryConfig,
  areBuildingGeometriesEqual,
  getDefaultBuildingGeometry,
  sanitizeBuildingGeometry,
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
import { downloadIfcFile } from './lib/exportIfc';
import { exportReel, type ReelMeasure } from './lib/exportReel';
import { dispatchFinish2D, nextFrames } from './lib/finish2d';
import { DEPTH_2D_SYNC_EVENT } from './lib/depth2d';
import type { RenderFinish2D } from './lib/archDepthEngine';
import { PdfViewSide, buildSheetPdf, downloadPdf } from './lib/exportPdf';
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
  FloorMaterialAssignment,
  LIBRARY_MATERIALS,
  getLibraryMaterial,
} from './lib/materialLibrary';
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
  CustomCallout,
  ElevationSlotState,
  OptionSlotId,
  getDefaultSlotState,
  loadSavedWorkspace,
  saveWorkspace,
} from './lib/storage';
import type { ParapetColors } from './lib/parapetDesigns';
import {
  CommandPalette, MoneyModal, PaletteCommand, PlanLinkPanel, ShareModal,
  TemplatesGallery, VersionsModal, WatermarkOverlay,
} from './components/Stage12';
import {
  AutosaveVersion, RoomSpec, addVersion, buildShareUrl, deleteVersion,
  loadRooms, loadVersions, parseShareHash, saveRooms,
} from './lib/stage12';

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
    !areBuildingGeometriesEqual(a.buildingGeometry, b.buildingGeometry) ||
    a.parapetStyle !== b.parapetStyle ||
    JSON.stringify(a.parapetColors ?? {}) !== JSON.stringify(b.parapetColors ?? {}) ||
    JSON.stringify(a.customCallouts ?? []) !== JSON.stringify(b.customCallouts ?? []) ||
    JSON.stringify(a.gridLinesInches ?? {}) !== JSON.stringify(b.gridLinesInches ?? {}) ||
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

  const aMatKeys = Object.keys(a.floorMaterials ?? {});
  const bMatKeys = Object.keys(b.floorMaterials ?? {});
  if (aMatKeys.length !== bMatKeys.length) return false;
  for (const key of aMatKeys) {
    const idx = Number(key);
    const am = a.floorMaterials?.[idx];
    const bm = b.floorMaterials?.[idx];
    if (
      !am || !bm ||
      am.materialId !== bm.materialId ||
      am.scale !== bm.scale ||
      am.rotationDeg !== bm.rotationDeg ||
      (am.tintHex ?? '') !== (bm.tintHex ?? '')
    ) return false;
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
      (ea.groupId ?? '') !== (eb.groupId ?? '') ||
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
      Boolean(ea.flippedVertical) !== Boolean(eb.flippedVertical) ||
      (ea.secondaryColor ?? '') !== (eb.secondaryColor ?? '') ||
      (ea.accentColor ?? '') !== (eb.accentColor ?? '') ||
      (ea.depthShadow ?? -1) !== (eb.depthShadow ?? -1) ||
      (ea.projectionInches ?? -1) !== (eb.projectionInches ?? -1) ||
      (ea.divisions ?? 0) !== (eb.divisions ?? 0) ||
      (ea.curtainStyle ?? '') !== (eb.curtainStyle ?? '') ||
      (ea.revealDepthInches ?? 0) !== (eb.revealDepthInches ?? 0) ||
      (ea.recessDepthInches ?? -1) !== (eb.recessDepthInches ?? -1) ||
      JSON.stringify(ea.dynamicParams ?? {}) !== JSON.stringify(eb.dynamicParams ?? {}) ||
      (ea.dynamicState ?? '') !== (eb.dynamicState ?? '') ||
      (ea.dynamicArray ?? 1) !== (eb.dynamicArray ?? 1) ||
      (ea.depthOverride ?? 'inherit') !== (eb.depthOverride ?? 'inherit') ||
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
/* Organised ribbon toolbar (Design / Elements / Materials / Formulas / */
/* One shared compact button + labelled group so every toolbar control  */
/* looks and behaves the same. Groups that cannot fit at narrow widths  */
/* View-Render / Client-Money / Export), all labelled and visible.      */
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
      className={`h-6 px-1.5 rounded border text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] disabled:opacity-45 disabled:cursor-not-allowed ${tone}`}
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
    <div
      className="flex items-center px-1 first:pl-0 shrink-0"
      role="group"
      aria-label={`${label} toolbar group`}
    >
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

/**
 * Top-level error boundary (C1): a render crash (e.g. corrupted stored
 * favourites) shows a recovery screen instead of a white screen. It never
 * clears the autosaved design — only favourites can be cleared, and only
 * when the user explicitly taps that button.
 */
export class AppErrorBoundary extends React.Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error('Facade Studio crashed:', error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F5F7] p-4">
        <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-6 shadow-lg" role="alert">
          <h1 className="text-base font-bold text-slate-900">Facade Studio hit a problem</h1>
          <p className="mt-2 text-sm text-slate-600">
            Something went wrong while loading. Your autosaved design is
            untouched — reloading usually fixes it. If it keeps happening,
            clear favourites only (your design stays saved) and reload.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => window.location.reload()}
              className="h-9 px-4 rounded-md bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF]">
              Reload
            </button>
            <button type="button"
              onClick={() => {
                try {
                  localStorage.removeItem('facade-fav-elements');
                  localStorage.removeItem('facade-studio-material-favourites-v1');
                } catch { /* private mode */ }
                window.location.reload();
              }}
              className="h-9 px-4 rounded-md border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50">
              Clear favourites only &amp; reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default function App() {
  // Restore auto-saved workspace (Opt A & Opt B slots) synchronously on first render
  // Stage 12 read-only share link: design rides in #s=... (no server).
  const [initialShare] = useState(() =>
    typeof window === 'undefined' ? null : parseShareHash(window.location.hash)
  );
  const readOnlyShare = initialShare !== null;
  const [initialSaved] = useState(() => {
    const saved = loadSavedWorkspace();
    if (!initialShare) return saved;
    return { ...saved, activeOption: 'A' as OptionSlotId,
      slots: { A: initialShare.slot, B: initialShare.slot } };
  });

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
  const [calloutMode, setCalloutMode] = useState<boolean>(false);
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
  /** OBJ + MTL export (Studio 3D model, for Blender): same pattern. */
  const [objExportRequest, setObjExportRequest] = useState<number>(0);
  const [isExportingObj, setIsExportingObj] = useState<boolean>(false);
  const [sheetModalOpen, setSheetModalOpen] = useState<boolean>(false);
  const [fourSideSheetOpen, setFourSideSheetOpen] = useState<boolean>(false);
  const [orthoRenderOpen, setOrthoRenderOpen] = useState<boolean>(false);
  const [boqModalOpen, setBoqModalOpen] = useState<boolean>(false);
  const [presentationOpen, setPresentationOpen] = useState<boolean>(false);
  const [clientPackOpen, setClientPackOpen] = useState<boolean>(false);
  const [detailingOpen, setDetailingOpen] = useState<boolean>(false);
  const [estimateOpen, setEstimateOpen] = useState<boolean>(false);
  const [colourSchemeOpen, setColourSchemeOpen] = useState<boolean>(false);
  const [licencesOpen, setLicencesOpen] = useState<boolean>(false);
  const [formulaOpen, setFormulaOpen] = useState<boolean>(false);
  const [topMenu, setTopMenu] = useState<'file' | 'export' | null>(null);
  // Export watchdog (v17.59): a model-export busy flag must NEVER stick
  // greyed in the Export menu (v17.58 bug). The viewport notifies on
  // finish/cancel; this is the backstop if anything still goes silent.
  useEffect(() => {
    const jobs: [boolean, () => void, string][] = [
      [isExportingGlb, () => setIsExportingGlb(false), 'GLB'],
      [isExportingSkp, () => setIsExportingSkp(false), 'SKP'],
      [isExportingObj, () => setIsExportingObj(false), 'OBJ'],
    ];
    const timers = jobs.filter(([busy]) => busy).map(([, clear, label]) =>
      window.setTimeout(() => { clear(); showExportToast(`${label} export took too long and was reset — tap Export → ${label} to retry.`, { error: true }); }, 200000));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [isExportingGlb, isExportingSkp, isExportingObj]);
  // Professional chrome (v17.7): collapsible panels, clean sheet,
  // shortcuts overlay, right-click menu, status-bar coordinates.
  const [leftCollapsed, setLeftCollapsed] = useState<boolean>(false);
  const [rightCollapsed, setRightCollapsed] = useState<boolean>(false);
  const [cleanSheet, setCleanSheet] = useState<boolean>(false);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const cursorCoordsTextRef = useRef<HTMLSpanElement>(null);
  const [formulaState, setFormulaState] = useState<FormulaState>(() => loadFormulaState());
  // Stage 12 panels/modals + rooms/versions/watermark
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false);
  const [templatesOpen, setTemplatesOpen] = useState<boolean>(false);
  const [versionsOpen, setVersionsOpen] = useState<boolean>(false);
  const [shareOpen, setShareOpen] = useState<boolean>(false);
  const [compareOpen, setCompareOpen] = useState<boolean>(false);
  const [commandLine, setCommandLine] = useState('');
  const [commandMsg, setCommandMsg] = useState('Type a command: M C E R S MI O · L REC A T D H · Z F P 2 3 · W DR B G SL MT FM');
  const commandModeRef = useRef<'move' | 'pan' | null>(null);
  const commandBufferRef = useRef('');
  const commandTimerRef = useRef<number | null>(null);
  const [compareBefore, setCompareBefore] = useState<string | null>(null);
  const [compareAfter, setCompareAfter] = useState<string | null>(null);
  const [moneyOpen, setMoneyOpen] = useState<boolean>(false);
  const [drawPlotOpen, setDrawPlotOpen] = useState<boolean>(false);
  const [shareWatermark, setShareWatermark] = useState<boolean>(initialShare?.watermark ?? true);
  const [watermarkPreview, setWatermarkPreview] = useState<boolean>(false);
  const [rooms, setRooms] = useState<RoomSpec[]>(() => initialShare?.rooms ?? loadRooms());
  const [versions, setVersions] = useState<AutosaveVersion[]>(() => loadVersions());
  const [autosavedAt, setAutosavedAt] = useState<number | null>(null);
  const [autosaveFailed, setAutosaveFailed] = useState<boolean>(false);
  const [pendingRestore, setPendingRestore] = useState<AutosaveVersion | null>(null);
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
    initialShare?.projectInfo ?? loadProjectInfo()
  );
  /** 2D canvas vs real 3D preview (design lives in state — nothing is lost). */
  const [viewMode, setViewMode] = useState<'2d' | '3d' | 'studio3d' | 'studio3dpro'>('2d');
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
    buildingGeometry,
    parapetStyle,
    parapetColors,
    floorColors,
    floorFinishes,
    elements,
  } = activeSlot;
  const floorMaterials = activeSlot.floorMaterials ?? {};
  // Two-side design: Front | Left Side | Right Side, each with its own
  // width and element list. Legacy elements (no side) are Front.
  const frontWidthFeet = activeSlot.plotWidthFeet;
  const sideWidthsFeet = activeSlot.sideWidthsFeet;
  const activeSide: FacadeSide = activeSlot.activeSide;
  const cornerSide = activeSlot.cornerSide;
  const plotWidthFeet = sideWidthsFeet[activeSide] ?? frontWidthFeet;
  const activeElements = useMemo(
    () => elements.filter((el) => (el.side ?? 'front') === activeSide),
    [elements, activeSide]
  );
  const sideCounts = useMemo<Record<FacadeSide, number>>(() => {
    const counts: Record<FacadeSide, number> = { front: 0, left: 0, right: 0, rear: 0 };
    for (const el of elements) counts[el.side ?? 'front'] += 1;
    return counts;
  }, [elements]);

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
        // Read-only share view: only side switching is allowed.
        if (readOnlyShare) {
          const norm = (x: ElevationSlotState) =>
            JSON.stringify({ ...x, activeSide: 'front', cornerSide: 'left' });
          if (norm(currentSlot) !== norm(nextSlot)) return prev;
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
    [activeOption, readOnlyShare]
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


  // Phase 5 interactive callouts + grid bubbles
  const activeCallouts = useMemo(
    () => (activeSlot.customCallouts ?? []).filter((c) => c.side === activeSide),
    [activeSlot.customCallouts, activeSide]
  );
  const activeGridLines = activeSlot.gridLinesInches?.[activeSide];
  const handleAddCallout = useCallback(
    (c: Omit<CustomCallout, 'id' | 'side'>) => {
      const next: CustomCallout = {
        ...c,
        id: `co-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        side: activeSide,
      };
      updateActiveSlot((slot) => ({ ...slot, customCallouts: [...(slot.customCallouts ?? []), next] }));
      setCalloutMode(false);
    },
    [activeSide, updateActiveSlot]
  );
  const handleUpdateCallout = useCallback(
    (id: string, patch: Partial<CustomCallout>, opts?: { skipHistory?: boolean }) => {
      updateActiveSlot(
        (slot) => ({
          ...slot,
          customCallouts: (slot.customCallouts ?? []).map((c) => (c.id === id ? { ...c, ...patch } : c)),
        }),
        { skipHistory: opts?.skipHistory, coalesceKey: `co:${id}` }
      );
    },
    [updateActiveSlot]
  );
  const handleDeleteCallout = useCallback(
    (id: string) => {
      updateActiveSlot((slot) => ({
        ...slot,
        customCallouts: (slot.customCallouts ?? []).filter((c) => c.id !== id),
      }));
    },
    [updateActiveSlot]
  );
  const handleUpdateGridLines = useCallback(
    (nextLines: number[], opts?: { skipHistory?: boolean }) => {
      updateActiveSlot(
        (slot) => ({
          ...slot,
          gridLinesInches: { ...(slot.gridLinesInches ?? {}), [activeSide]: nextLines },
        }),
        { skipHistory: opts?.skipHistory, coalesceKey: `grid:${activeSide}` }
      );
    },
    [activeSide, updateActiveSlot]
  );

  // Phase 5 dark studio chrome (UI only; drawing/exports stay light)
  const [studioTheme, setStudioTheme] = useState<'light' | 'dark'>(() => {
    try {
      return window.localStorage.getItem('facade-studio-ui-theme-v1') === 'dark' ? 'dark' : 'light';
    } catch { return 'light'; }
  });
  useEffect(() => {
    document.documentElement.dataset.studioTheme = studioTheme;
    try { window.localStorage.setItem('facade-studio-ui-theme-v1', studioTheme); } catch { /* ignore */ }
  }, [studioTheme]);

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
        datumSettings.plinthHeightInches,
        buildingGeometry
      ),
    [plotWidthFeet, upperFloors, datumSettings.plinthHeightInches, buildingGeometry]
  );

  const frontModel = useMemo(
    () =>
      computeElevationModel(
        frontWidthFeet,
        upperFloors,
        datumSettings.plinthHeightInches,
        buildingGeometry
      ),
    [frontWidthFeet, upperFloors, datumSettings.plinthHeightInches, buildingGeometry]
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

  const latestWorkspaceRef = useRef({ activeOption, slots, snapEnabled, datumSettings, compoundZoneEnabled });
  latestWorkspaceRef.current = { activeOption, slots, snapEnabled, datumSettings, compoundZoneEnabled };
  useEffect(() => {
    if (readOnlyShare) return;
    const timer = window.setTimeout(() => {
      // Only claim "Autosaved" when the write actually succeeded (C3).
      if (saveWorkspace(latestWorkspaceRef.current)) {
        setAutosavedAt(Date.now());
        setAutosaveFailed(false);
      } else {
        setAutosaveFailed(true);
      }
    }, detectDeviceTier() === 'desktop' ? 400 : 1500);
    return () => window.clearTimeout(timer);
  }, [activeOption, slots, snapEnabled, datumSettings, compoundZoneEnabled, readOnlyShare]);
  useEffect(() => {
    if (readOnlyShare) return;
    const flush = () => saveWorkspace(latestWorkspaceRef.current);
    window.addEventListener('beforeunload', flush);
    return () => window.removeEventListener('beforeunload', flush);
  }, [readOnlyShare]);

  // Stage 12 version ring: snapshot 10s after edits settle (deduped, max 12).
  useEffect(() => {
    if (readOnlyShare) return;
    const t = window.setTimeout(() => {
      setVersions((prev) => addVersion(prev, slots[activeOption], `Autosave Opt ${activeOption}`)[0]);
    }, 10000);
    return () => window.clearTimeout(t);
  }, [slots, activeOption, readOnlyShare]);

  // Pasting a share link into an already-open tab only changes the hash;
  // reload so read-only mode actually engages (and vice versa).
  useEffect(() => {
    const onHash = () => {
      const hasShare = parseShareHash(window.location.hash) !== null;
      if (hasShare !== readOnlyShare) window.location.reload();
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [readOnlyShare]);

  const handleRoomsChange = useCallback((next: RoomSpec[]) => {
    setRooms(next);
    if (!readOnlyShare) saveRooms(next);
  }, [readOnlyShare]);

  // Persist Project Info (localStorage) and keep the sheet title block in
  // sync with it — one fill, everywhere.
  useEffect(() => {
    if (!readOnlyShare) saveProjectInfo(projectInfo);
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
      const expanded = expandGroupSelection(elements, [id]);
      if (opts?.shiftKey) {
        setSelectedIds((prev) =>
          prev.includes(id)
            ? prev.filter((x) => !expanded.includes(x))
            : [...new Set([...prev, ...expanded])]
        );
        return;
      }
      setSelectedIds(expanded);
    },
    [elements]
  );

  const handleMarqueeSelect = useCallback(
    (ids: string[], additive: boolean) => {
      const expanded = expandGroupSelection(elements, ids);
      setSelectedIds((prev) =>
        additive ? [...new Set([...prev, ...expanded])] : expanded
      );
    },
    [elements]
  );

  const cadApply = useCallback(
    (fn: (els: FacadeElement[]) => FacadeElement[]) => {
      updateActiveSlot((slot) => ({ ...slot, elements: fn(slot.elements) }));
    },
    [updateActiveSlot]
  );
  const handleCadGroup = useCallback(() => {
    if (selectedIds.length < 2) return;
    const gid = `grp-${Date.now().toString(36)}`;
    cadApply((els) =>
      els.map((el) => (selectedIds.includes(el.id) ? { ...el, groupId: gid } : el))
    );
  }, [selectedIds, cadApply]);
  const handleCadUngroup = useCallback(() => {
    cadApply((els) =>
      els.map((el) =>
        selectedIds.includes(el.id) ? { ...el, groupId: undefined } : el
      )
    );
  }, [selectedIds, cadApply]);
  const handleCadStack = useCallback(() => {
    updateActiveSlot((slot) => {
      const sideModel = computeElevationModel(
        slot.sideWidthsFeet[activeSide] ?? slot.plotWidthFeet,
        slot.upperFloors,
        datumSettings.plinthHeightInches,
        slot.buildingGeometry
      );
      const result = stackToFloors(slot.elements, selectedIds, sideModel);
      return { ...slot, elements: result.elements };
    });
  }, [selectedIds, activeSide, datumSettings.plinthHeightInches, updateActiveSlot]);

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
        buildingGeometry: sanitizeBuildingGeometry(source.buildingGeometry),
        parapetStyle: source.parapetStyle,
        parapetColors: { ...(source.parapetColors ?? {}) },
        floorColors: { ...source.floorColors },
        floorFinishes: { ...source.floorFinishes },
        floorMaterials: { ...(source.floorMaterials ?? {}) },
        customCallouts: (source.customCallouts ?? []).map((c) => ({ ...c })),
        gridLinesInches: source.gridLinesInches
          ? Object.fromEntries(Object.entries(source.gridLinesInches).map(([k, v]) => [k, [...(v ?? [])]]))
          : undefined,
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


  const handleApplyFormulas = useCallback((v: Record<string, number>) => {
    saveFormulaState(formulaState);
    // Rates feed Estimate/BOQ (window per-unit approx = sqft rate x family area; cladding per sqft)
    try {
      const rates = loadEstimateRates().map((r) =>
        r.categoryId === 'windows' ? { ...r, rate: Math.max(0, Math.round((v.WindowRate || 0) * (v.WindowW || 0) * (v.WindowH || 0))) }
        : r.categoryId === 'cladding-panels' ? { ...r, rate: Math.max(0, Math.round(v.WallRate || 0)) } : r);
      saveEstimateRates(rates);
    } catch { /* rates optional */ }
    const plotW = Math.min(500, Math.max(1, v.PlotW || frontWidthFeet));
    const floors = Math.min(MAX_UPPER_FLOORS, Math.max(MIN_UPPER_FLOORS, Math.round(v.Floors ?? upperFloors)));
    const geometry = sanitizeBuildingGeometry({
      parapetHeightInches: Math.round(v.Parapet ?? 39),
      floorOverrides: Object.fromEntries(Array.from({ length: floors + 1 }, (_, i) => [i, {
        ...(buildingGeometry.floorOverrides[i] ?? {}),
        clearHeightInches: Math.round((v.FloorH || 10) * 12),
        slabThicknessInches: Math.round(v.Slab ?? 6),
      }])),
    });
    setDatumSettings((d) => ({ ...d, sillHeightInches: Math.round(v.Sill ?? d.sillHeightInches), lintelHeightInches: Math.round(v.Lintel ?? d.lintelHeightInches) }));
    const winW = Math.max(12, Math.round((v.WindowW || 5) * 12));
    const winH = Math.max(12, Math.round((v.WindowH || 4) * 12));
    const fam = windowFamily(winW, winH);
    updateActiveSlot((slot) => {
      const prevModel = computeElevationModel(slot.plotWidthFeet, slot.upperFloors, datumSettings.plinthHeightInches, slot.buildingGeometry);
      const nextModel = computeElevationModel(plotW, floors, datumSettings.plinthHeightInches, geometry);
      let els = slot.elements.map((el) => {
        const isWin = FORMULA_CAT[el.kind] === 'windows';
        let next = { ...el };
        // remap Y to same floor in new geometry
        if (el.yInches >= prevModel.terraceLevelInches) next.yInches = el.yInches + (nextModel.terraceLevelInches - prevModel.terraceLevelInches);
        else {
          const pf = findElementFloor(prevModel, el.yInches, el.heightInches);
          const nf = nextModel.floors[Math.min(pf.index, nextModel.floors.length - 1)];
          if (nf) next.yInches = nf.floorLevelInches + (el.yInches - pf.floorLevelInches);
        }
        if (isWin && formulaState.resizeWindows) {
          next.widthInches = winW; next.heightInches = winH; next.divisions = fam.divisions;
        }
        if (isWin && formulaState.alignSill) {
          const nf = findElementFloor(nextModel, next.yInches, next.heightInches);
          next.yInches = nf.floorLevelInches + Math.round(v.Sill ?? 36);
        }
        const sideW = (el.side ?? 'front') === 'front' || el.side === 'rear' ? plotW : (slot.sideWidthsFeet[el.side ?? 'front'] ?? plotW);
        const m = computeElevationModel(sideW, floors, datumSettings.plinthHeightInches, geometry);
        const c = clampElementPosition(next.xInches, next.yInches, next.widthInches, next.heightInches, m, next.kind);
        return { ...next, xInches: c.xInches, yInches: c.yInches };
      }).filter((el) => isRoofElementKind(el.kind) || el.yInches < nextModel.parapetTopInches);
      // Constraints: equal spacing / centre window groups per side+floor
      if (formulaState.equalSpacing || formulaState.centre) {
        const groups = new Map<string, typeof els>();
        for (const el of els) if (FORMULA_CAT[el.kind] === 'windows') {
          const key = `${el.side ?? 'front'}|${Math.round(el.yInches / 12)}`;
          groups.set(key, [...(groups.get(key) ?? []), el]);
        }
        const xById = new Map<string, number>();
        for (const group of groups.values()) {
          const sorted = [...group].sort((a, b) => a.xInches - b.xInches);
          const side = sorted[0].side ?? 'front';
          const widthIn = ((side === 'front' || side === 'rear') ? plotW : (slot.sideWidthsFeet[side] ?? plotW)) * 12;
          const totalW = sorted.reduce((sum, e) => sum + e.widthInches, 0);
          if (formulaState.equalSpacing && sorted.length > 1) {
            const gap = Math.max(0, (widthIn - totalW) / (sorted.length + 1));
            let x = gap;
            for (const e of sorted) { xById.set(e.id, Math.round(x)); x += e.widthInches + gap; }
          } else if (formulaState.centre && sorted.length >= 1) {
            const span = sorted[sorted.length - 1].xInches + sorted[sorted.length - 1].widthInches - sorted[0].xInches;
            const start = Math.max(0, (widthIn - span) / 2);
            const dx = start - sorted[0].xInches;
            for (const e of sorted) xById.set(e.id, Math.round(e.xInches + dx));
          }
        }
        els = els.map((el) => xById.has(el.id) ? { ...el, xInches: xById.get(el.id)! } : el);
      }
      return { ...slot, plotWidthFeet: plotW, upperFloors: floors, buildingGeometry: geometry,
        sideWidthsFeet: { ...slot.sideWidthsFeet, front: plotW, rear: plotW }, elements: els };
    });
  }, [formulaState, frontWidthFeet, upperFloors, buildingGeometry, datumSettings.plinthHeightInches, updateActiveSlot]);

  const handleUpperFloorsChange = useCallback(
    (next: number) => {
      const clamped = Math.min(MAX_UPPER_FLOORS, Math.max(MIN_UPPER_FLOORS, next));

      const prevModel = computeElevationModel(
        plotWidthFeet, upperFloors, datumSettings.plinthHeightInches, buildingGeometry
      );
      const nextModel = computeElevationModel(
        plotWidthFeet, clamped, datumSettings.plinthHeightInches, buildingGeometry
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
                clamped, datumSettings.plinthHeightInches, slot.buildingGeometry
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


  const handleBuildingGeometryChange = useCallback(
    (nextRaw: BuildingGeometryConfig) => {
      const next = sanitizeBuildingGeometry(nextRaw);
      updateActiveSlot((slot) => {
        const prev = sanitizeBuildingGeometry(slot.buildingGeometry);
        const remapped = slot.elements.map((el) => {
          const widthFt = slot.sideWidthsFeet[el.side ?? 'front'] ?? slot.plotWidthFeet;
          const prevModel = computeElevationModel(widthFt, slot.upperFloors, datumSettings.plinthHeightInches, prev);
          const nextModel = computeElevationModel(widthFt, slot.upperFloors, datumSettings.plinthHeightInches, next);
          let dy = 0;
          if (el.yInches >= prevModel.terraceLevelInches) dy = nextModel.terraceLevelInches - prevModel.terraceLevelInches;
          else {
            const pf = findElementFloor(prevModel, el.yInches, el.heightInches);
            const nf = nextModel.floors[pf.index];
            if (nf) dy = nf.floorLevelInches - pf.floorLevelInches;
          }
          if (dy === 0) return el;
          const clamped = clampElementPosition(el.xInches, el.yInches + dy, el.widthInches, el.heightInches, nextModel, el.kind);
          return { ...el, xInches: clamped.xInches, yInches: clamped.yInches };
        });
        return { ...slot, buildingGeometry: next, elements: remapped };
      });
    },
    [datumSettings.plinthHeightInches, updateActiveSlot]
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
                nextPlinth,
                slot.buildingGeometry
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

  const handleParapetColorsChange = useCallback(
    (colors: ParapetColors) => {
      updateActiveSlot((slot) => ({ ...slot, parapetColors: colors }), { coalesceKey: 'parapet-colours' });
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

  /** Stage 8 Material Library: apply/clear a library texture on a floor
   *  wall zone. Keeps floor colour/finish in sync with the material's
   *  representative hex/finish so BOQ, exports and legacy views agree. */
  const handleFloorLibraryMaterialChange = useCallback(
    (floorIndex: number, assignment: FloorMaterialAssignment | null) => {
      updateActiveSlot(
        (slot) => {
          const nextMaterials = { ...(slot.floorMaterials ?? {}) };
          if (assignment) nextMaterials[floorIndex] = assignment;
          else delete nextMaterials[floorIndex];
          const libMat = assignment
            ? getLibraryMaterial(assignment.materialId)
            : null;
          return {
            ...slot,
            floorMaterials: nextMaterials,
            ...(libMat
              ? {
                  floorColors: {
                    ...slot.floorColors,
                    [floorIndex]: libMat.baseHex,
                  },
                  floorFinishes: {
                    ...slot.floorFinishes,
                    [floorIndex]: libMat.finish,
                  },
                }
              : {}),
          };
        },
        { coalesceKey: `floor-library-material:${floorIndex}` }
      );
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
          'divisions' in patch ||
          'curtainStyle' in patch;
        if (!isStylePatch) {
          if ('color' in patch) {
            coalesceKey = `el-color:${id}`;
          } else if ('depthShadow' in patch) {
            coalesceKey = `el-depth:${id}`;
          } else if ('recessDepthInches' in patch) {
            coalesceKey = `el-recess:${id}`;
          } else if ('revealDepthInches' in patch) {
            coalesceKey = `el-reveal:${id}`;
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
          if ((slot.elements[j].side ?? 'front') === (target.side ?? 'front') && elementsOverlap(target, slot.elements[j])) {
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
          if ((slot.elements[j].side ?? 'front') === (target.side ?? 'front') && elementsOverlap(target, slot.elements[j])) {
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
                datumSettings.plinthHeightInches,
                built.buildingGeometry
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
                        datumSettings.plinthHeightInches,
                        built.buildingGeometry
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
        plotWidthFeet: built.sideWidthsFeet?.front ?? slot.plotWidthFeet,
        sideWidthsFeet: built.sideWidthsFeet ?? slot.sideWidthsFeet,
        activeSide: built.activeSide ?? 'front',
        cornerSide: built.cornerSide ?? slot.cornerSide,
        upperFloors: built.upperFloors,
        buildingGeometry: built.buildingGeometry
          ? sanitizeBuildingGeometry(built.buildingGeometry)
          : getDefaultBuildingGeometry(),
        parapetStyle: built.parapetStyle,
        parapetColors: {},
        floorColors: built.floorColors,
        floorFinishes: built.floorFinishes,
        floorMaterials: {},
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
                datumSettings.plinthHeightInches,
                slot.buildingGeometry
              );
              return slot.elements.map((el) => {
                if (el.yInches < PLINTH_INCHES) return el;
                const elModel = computeElevationModel(
                  slot.sideWidthsFeet[el.side ?? 'front'] ?? slot.plotWidthFeet,
                  slot.upperFloors,
                  datumSettings.plinthHeightInches,
                  slot.buildingGeometry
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
        buildingGeometry: sanitizeBuildingGeometry(slot.buildingGeometry),
        parapetStyle: slot.parapetStyle,
        parapetColors: { ...(slot.parapetColors ?? {}) },
        floorColors: { ...slot.floorColors },
        floorFinishes: { ...slot.floorFinishes },
        floorMaterials: { ...(slot.floorMaterials ?? {}) },
        customCallouts: (slot.customCallouts ?? []).map((c) => ({ ...c })),
        gridLinesInches: slot.gridLinesInches
          ? Object.fromEntries(Object.entries(slot.gridLinesInches).map(([k, v]) => [k, [...(v ?? [])]]))
          : undefined,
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

  /** IFC4 for Revit (Insert > Link IFC): storeys, walls, slabs, windows,
   *  doors + proxies for every element on all four sides. */
  const handleDownloadIfc = () => {
    downloadIfcFile(
      {
        projectName: projectInfo.projectName || 'Facade Studio Elevation',
        model: frontModel,
        depthFeet: sideWidthsFeet.right ?? sideWidthsFeet.left ?? 30,
        elements,
        floorColors,
      },
      `${buildExportBasename()}.ifc`
    );
  };

  /**
   * Vector PDF sheet (Stage 11): view page per side with elements
   * first, then priced BOQ, then estimate — real vector operators
   * from the element schema, no raster, no repeated rows.
   */
  const handleDownloadVectorPdfSheet = () => {
    const sideLabels: Record<FacadeSide, string> = {
      front: 'Front Elevation',
      left: 'Left Side Elevation',
      right: 'Right Side Elevation',
      rear: 'Rear Elevation',
    };
    const views: PdfViewSide[] = (
      ['front', 'left', 'right', 'rear'] as FacadeSide[]
    ).map((side) => ({
      side,
      label: sideLabels[side],
      model: computeElevationModel(
        sideWidthsFeet[side] ?? frontWidthFeet,
        upperFloors,
        datumSettings.plinthHeightInches,
        buildingGeometry
      ),
      elements: elements.filter((el) => (el.side ?? 'front') === side),
      floorColors,
    }));
    const bytes = buildSheetPdf({
      title:
        projectInfo.projectName || sheetOptions.projectName || 'Front Elevation',
      optionId: activeOption,
      projectInfo,
      views,
      elements,
    });
    downloadPdf(bytes, `${buildExportBasename()}-sheet.pdf`);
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
    // v17.58: GLB exports the Studio 3D model; old 3D is view-only.
    if (isExportingGlb) return;
    setIsExportingGlb(true);
    setGlbExportRequest((n) => n + 1);
    setViewMode((v) => (v === 'studio3dpro' ? v : 'studio3d'));
  };

  const skpFileName = glbFileName.replace(/\.glb$/i, '.skp');

  /** SketchUp Free: real .skp, then Import → My Device in SketchUp web. */
  const handleDownloadSkp = () => {
    // v17.58: SKP exports the Studio 3D model; old 3D is view-only.
    if (isExportingSkp) return;
    setIsExportingSkp(true);
    setSkpExportRequest((n) => n + 1);
    setViewMode((v) => (v === 'studio3dpro' ? v : 'studio3d'));
  };

  /** OBJ + MTL: the Studio 3D scene exports itself (metres, colours). */
  const handleDownloadObj = () => {
    if (isExportingObj) return;
    setIsExportingObj(true);
    setObjExportRequest((n) => n + 1);
    setViewMode((v) => (v === 'studio3dpro' ? v : 'studio3d'));
  };

  const captureCompare = (which: 'before' | 'after') => {
    const svgEl = canvasRef.current?.getSvgElement();
    if (!svgEl) return;
    const url = elevationSvgToObjectUrl(svgEl);
    if (which === 'before') setCompareBefore((prev) => { if (prev) URL.revokeObjectURL(prev); return url; });
    else setCompareAfter((prev) => { if (prev) URL.revokeObjectURL(prev); return url; });
  };
  const compareUrlsRef = useRef<{ before: string | null; after: string | null; pres: string | null }>({ before: null, after: null, pres: null });
  compareUrlsRef.current = { before: compareBefore, after: compareAfter, pres: presentationImageUrl };
  useEffect(() => () => {
    const u = compareUrlsRef.current;
    if (u.before) URL.revokeObjectURL(u.before);
    if (u.after) URL.revokeObjectURL(u.after);
    if (u.pres) URL.revokeObjectURL(u.pres);
  }, []);
  const handleOpenCompare = () => {
    if (!compareAfter) captureCompare('after');
    setCompareOpen(true);
  };

  const [reelBusy, setReelBusy] = useState(false);
  const handleDownloadReel = async () => {
    const svgEl = canvasRef.current?.getSvgElement();
    if (!svgEl || reelBusy) return;
    setReelBusy(true);
    // v17.74 clay -> real transition: capture the elevation in its real
    // finish AND in true SketchUp Clay (temporary finish switch, not
    // persisted), restore the user's finish, then export the wipe.
    const origFinish = (svgEl.dataset.finishMode || 'hand-rendered') as RenderFinish2D;
    const measureLive = (): ReelMeasure | undefined => {
      const live = canvasRef.current?.getSvgElement();
      if (!live) return undefined;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, groundY = 0;
      live.querySelectorAll('[data-reel-content]').forEach((el) => {
        try {
          const b = (el as SVGGraphicsElement).getBBox();
          if (!b.width || !b.height) return;
          minX = Math.min(minX, b.x); minY = Math.min(minY, b.y);
          maxX = Math.max(maxX, b.x + b.width); maxY = Math.max(maxY, b.y + b.height);
          if ((el as HTMLElement).dataset.reelContent === 'ground') groundY = b.y + b.height - 4;
        } catch { /* ignore */ }
      });
      return isFinite(minX) ? { minX, minY, maxX, maxY, groundY } : undefined;
    };
    let realMeasure: ReelMeasure | undefined;
    let clayMeasure: ReelMeasure | undefined;
    try {
      let realSvg: SVGSVGElement;
      let claySvg: SVGSVGElement;
      if (origFinish === 'sketchup-clay') {
        claySvg = svgEl.cloneNode(true) as SVGSVGElement;
        clayMeasure = measureLive();
        dispatchFinish2D('hand-rendered');
        await nextFrames(3);
        realSvg = (canvasRef.current?.getSvgElement() ?? svgEl).cloneNode(true) as SVGSVGElement;
        realMeasure = measureLive();
      } else {
        realSvg = svgEl.cloneNode(true) as SVGSVGElement;
        realMeasure = measureLive();
        dispatchFinish2D('sketchup-clay');
        await nextFrames(3);
        claySvg = (canvasRef.current?.getSvgElement() ?? svgEl).cloneNode(true) as SVGSVGElement;
        clayMeasure = measureLive();
      }
      dispatchFinish2D(origFinish);
      await nextFrames(2);
      // Beat 2: flat pure 2D — Depth OFF capture (event only, the
      // user's stored Depth setting is not changed), then restore.
      const origDepthOn = (canvasRef.current?.getSvgElement() ?? svgEl).dataset.depth !== 'off';
      window.dispatchEvent(new CustomEvent<boolean>(DEPTH_2D_SYNC_EVENT, { detail: false }));
      await nextFrames(3);
      const flatSvg = (canvasRef.current?.getSvgElement() ?? svgEl).cloneNode(true) as SVGSVGElement;
      const flatMeasure = measureLive();
      window.dispatchEvent(new CustomEvent<boolean>(DEPTH_2D_SYNC_EVENT, { detail: origDepthOn }));
      await nextFrames(2);
      const liveSvg = canvasRef.current?.getSvgElement() ?? svgEl;
      await exportReel(liveSvg, projectInfo.projectName || 'Facade Elevation', buildExportBasename(), undefined, { realSvg, claySvg, flatSvg, realMeasure, clayMeasure, flatMeasure });
    } finally {
      dispatchFinish2D(origFinish);
      setReelBusy(false);
    }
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
          datumSettings.plinthHeightInches,
          slotA.buildingGeometry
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
          datumSettings.plinthHeightInches,
          slotB.buildingGeometry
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
              parapetColors={slot.parapetColors}
              elements={slot.elements.filter(
                (el) => (el.side ?? 'front') === 'front'
              )}
              floorColors={slot.floorColors}
              floorFinishes={slot.floorFinishes}
              floorMaterials={slot.floorMaterials}
              selectedId={null}
              snapEnabled={false}
              dropPreview={null}
              fixedSize={{
                width: spec.logicalSvgW,
                height: spec.logicalSvgH,
              }}
              fixedPxPerInch={spec.sharedPxPerInch}
              projectTitle={projectInfo.projectName.trim() || 'Contemporary Facade'}
              customCallouts={(slot.customCallouts ?? []).filter((c) => c.side === 'front')}
              gridLinesInches={slot.gridLinesInches?.front}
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

  // Keyboard / assistive activation of a library card (C6): Enter/Space
  // fire click with detail 0; pointer clicks never reach here (guarded in
  // ControlPanel), so this cannot double-add after a pointer tap/drag.
  const handleLibraryItemActivate = (kind: ElementKind) => {
    if (viewMode === '3d') {
      setArmedKind3d(kind);
      setCommandMsg(`${getElementDefinition(kind).name} armed — click a wall in 3D to place it`);
      return;
    }
    const placed = computeQuickPlacement(kind, model, activeElements.length, snapEnabled);
    const nextEl: FacadeElement = { ...placed, side: activeSide, id: createElementId() };
    updateActiveSlot((slot) => ({ ...slot, elements: [...slot.elements, nextEl] }));
    setSelectedId(nextEl.id);
    setCommandMsg(`${getElementDefinition(kind).name} added — drag to position, arrows nudge`);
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
      if (isDragging && viewMode === '2d' && canvasRef.current) {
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
        } else if (viewMode === 'studio3d' || viewMode === 'studio3dpro') {
          // Drop on Studio 3D (C10): actually add the element at the
          // default placement instead of silently doing nothing.
          const overViewport = Boolean(
            document.elementFromPoint(e.clientX, e.clientY)?.closest('main')
          );
          if (overViewport) {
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
            setCommandMsg(
              `${getElementDefinition(current.kind).name} added on ${activeSide} — switch to 2D to position it exactly`
            );
          } else {
            setCommandMsg('Drop on the Studio 3D / Studio 3D Pro view to add the element');
          }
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

    const handleCancel = (e: PointerEvent) => {
      // Ignore cancels from other pointers (e.g. second touch) (C11).
      if (libraryDragRef.current && e.pointerId !== libraryDragRef.current.pointerId) return;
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


  // AutoCAD/SketchUp command set (v17.17) — exact approved list.
  const addElementByKind = useCallback((kind: FacadeElement['kind']) => {
    const placed = computeQuickPlacement(kind, model, activeElements.length, snapEnabled);
    const nextEl: FacadeElement = { ...placed, side: activeSide, id: createElementId() };
    updateActiveSlot((slot) => ({ ...slot, elements: [...slot.elements, nextEl] }));
    setSelectedId(nextEl.id);
    setCommandMsg(`${kind} placed — drag to position, arrows nudge`);
  }, [model, activeElements.length, snapEnabled, activeSide, updateActiveSlot]);

  const runCommand = useCallback((raw: string) => {
    const cmd = raw.trim().toUpperCase();
    const needSel = () => { if (selectedIds.length === 0) { setCommandMsg(`${cmd}: select an element first (Space cycles selection)`); return true; } return false; };
    switch (cmd) {
      case 'M': commandModeRef.current = 'move'; setCommandMsg('MOVE: arrow keys move selected 6" · Esc ends'); break;
      case 'C': if (!needSel()) { handleDuplicateSelected(); setCommandMsg('COPY: duplicated selected (+12")'); } break;
      case 'E': if (!needSel()) { handleDeleteSelected(); setCommandMsg('ERASE: deleted selected'); } break;
      case 'R': if (!needSel()) { cadApply((els) => els.map((el) => selectedIds.includes(el.id)
        ? { ...el, widthInches: el.heightInches, heightInches: el.widthInches } : el)); setCommandMsg('ROTATE: width/height swapped 90°'); } break;
      case 'S': if (!needSel()) { cadApply((els) => els.map((el) => selectedIds.includes(el.id)
        ? { ...el, widthInches: Math.round(el.widthInches * 1.1), heightInches: Math.round(el.heightInches * 1.1) } : el)); setCommandMsg('SCALE: +10% (repeat S to grow)'); } break;
      case 'MI': if (!needSel()) { cadApply((els) => els.map((el) => selectedIds.includes(el.id)
        ? { ...el, mirrored: !el.mirrored } : el)); setCommandMsg('MIRROR: flipped selected horizontally'); } break;
      case 'O': if (!needSel()) { handleDuplicateSelected(); setCommandMsg('OFFSET: copy offset 12"'); } break;
      case 'L': setMeasureMode((v) => !v); setMeasurePoints([]); setCommandMsg('LINE/MEASURE: click two points on elevation'); break;
      case 'REC': addElementByKind('cladding-panel'); break;
      case 'A': addElementByKind('arched-window'); break;
      case 'T': addElementByKind('house-number-plaque'); setCommandMsg('TEXT: plaque placed — double-click to edit label'); break;
      case 'D': setMeasureMode(true); setMeasurePoints([]); setCommandMsg('DIMENSION/MEASURE: click two points'); break;
      case 'H': window.dispatchEvent(new CustomEvent('facade-open-section', { detail: 'walls' })); setCommandMsg('HATCH/MATERIAL: floor finishes in left panel'); break;
      case 'Z': window.dispatchEvent(new CustomEvent('facade-zoom-step', { detail: 1 })); setCommandMsg('ZOOM in (F = fit)'); break;
      case 'F': window.dispatchEvent(new CustomEvent('facade-zoom-fit')); setCommandMsg('FIT: elevation fitted to canvas'); break;
      case 'P': commandModeRef.current = 'pan'; setCommandMsg('PAN: arrow keys scroll canvas · Esc ends'); break;
      case '2': setViewMode('2d'); setCommandMsg('2D elevation view'); break;
      case '3': setViewMode('3d'); setCommandMsg('3D preview'); break;
      case 'W': setCommandMsg('WINDOW SELECT: drag a box on empty canvas to marquee-select'); break;
      case 'DR': addElementByKind('flush-grooved-door'); break;
      case 'B': addElementByKind('balcony'); break;
      case 'G': if (selectedIds.length >= 2) { handleCadGroup(); setCommandMsg('GROUP: selected grouped (Ctrl+G)'); } else setCommandMsg('G: select 2+ elements first'); break;
      case 'SL': addElementByKind('balcony-glass-slider'); break;
      case 'MT': if (selectedIds.length >= 2) { cadApply((els) => matchElementSize(els, selectedIds, 'both', model)); setCommandMsg('MATCH: size matched to last selected'); } else setCommandMsg('MT: select 2+ elements first'); break;
      case 'FM': setFormulaOpen(true); setCommandMsg('FORMULA engine open'); break;
      default: setCommandMsg(`Unknown command "${cmd}" — press ? for the full list`); return false;
    }
    return true;
  }, [selectedIds, handleDuplicateSelected, handleDeleteSelected, handleCadGroup, cadApply, model, addElementByKind]);
  const runCommandRef = useRef(runCommand);
  runCommandRef.current = runCommand;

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

      // Stage 12 shortcuts (work even over modals where sensible)
      if (e.key === '?' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault(); setShortcutsOpen((v) => !v); return;
      }
      if (e.key === 'Escape' && (cleanSheet || shortcutsOpen || ctxMenu)) {
        e.preventDefault(); setCleanSheet(false); setShortcutsOpen(false); setCtxMenu(null); return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault(); setPaletteOpen((v) => !v); return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault(); if (!readOnlyShare) void handleSaveProject(); return;
      }
      if (e.altKey && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        handleSwitchSide((['front', 'left', 'right', 'rear'] as FacadeSide[])[Number(e.key) - 1]);
        return;
      }
      if (
        paletteOpen || templatesOpen || versionsOpen || shareOpen || moneyOpen ||
        confirmNewOpen ||
        confirmCopyOpen ||
        pendingPresetId !== null ||
        pendingUserPresetId !== null ||
        pendingSnapshotId !== null ||
        sheetModalOpen ||
        fourSideSheetOpen ||
        orthoRenderOpen ||
        boqModalOpen ||
        presentationOpen ||
        clientPackOpen ||
        detailingOpen ||
        estimateOpen ||
        colourSchemeOpen ||
        licencesOpen ||
        formulaOpen ||
        compareOpen ||
        shortcutsOpen ||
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
        commandModeRef.current = null;
        commandBufferRef.current = ''; setCommandLine('');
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

      if ((e.ctrlKey || e.metaKey) && keyLower === 'p') {
        e.preventDefault(); setSheetModalOpen(true); return;
      }
      if (isEditingControl) return;

      // Command line typing (v17.17): letters buffer up, multi-letter
      // commands (MI REC DR SL MT FM) resolve on the next key or after a
      // short pause; Enter runs the buffer, Space cycles selection.
      const MULTI = ['MI', 'REC', 'DR', 'SL', 'MT', 'FM'];
      const SINGLE = ['M','C','E','R','S','O','L','A','T','D','H','Z','F','P','W','B','G','2','3'];
      if (!e.ctrlKey && !e.metaKey && !e.altKey && /^[a-zA-Z0-9]$/.test(e.key)) {
        e.preventDefault();
        const buf = (commandBufferRef.current + e.key.toUpperCase()).slice(-3);
        commandBufferRef.current = buf;
        setCommandLine(buf);
        if (commandTimerRef.current) window.clearTimeout(commandTimerRef.current);
        if (MULTI.includes(buf)) {
          commandBufferRef.current = ''; setCommandLine('');
          runCommandRef.current(buf);
        } else if (MULTI.some((m) => m.startsWith(buf)) || buf === 'RE') {
          commandTimerRef.current = window.setTimeout(() => {
            const b = commandBufferRef.current;
            commandBufferRef.current = ''; setCommandLine('');
            if (SINGLE.includes(b)) runCommandRef.current(b);
            else if (b) setCommandMsg(`Unknown command "${b}" — press ? for the full list`);
          }, 550);
        } else if (SINGLE.includes(buf)) {
          commandBufferRef.current = ''; setCommandLine('');
          runCommandRef.current(buf);
        } else {
          commandBufferRef.current = ''; setCommandLine('');
          setCommandMsg(`Unknown command "${buf}" — press ? for the full list`);
        }
        return;
      }
      if (e.key === 'Enter' && commandBufferRef.current) {
        e.preventDefault();
        const b = commandBufferRef.current;
        commandBufferRef.current = ''; setCommandLine('');
        runCommandRef.current(b);
        return;
      }
      if (e.key === ' ' && !e.ctrlKey && !e.metaKey) {
        // A focused button/link keeps its native Space activation (C6);
        // Space only cycles selection when focus is on the canvas/body.
        if (target?.closest('button, a[href], [role="button"], summary')) return;
        e.preventDefault();
        const list = activeElements;
        if (list.length) {
          const idx = list.findIndex((el) => el.id === selectedId);
          const next = list[(idx + 1) % list.length];
          setSelectedId(next.id);
          setCommandMsg(`SELECT: ${next.label} (${(idx + 1) % list.length + 1}/${list.length}) — Space for next`);
        }
        return;
      }
      if (
        commandModeRef.current === 'pan' &&
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')
      ) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('facade-pan', { detail: {
          dx: e.key === 'ArrowLeft' ? -80 : e.key === 'ArrowRight' ? 80 : 0,
          dy: e.key === 'ArrowUp' ? -80 : e.key === 'ArrowDown' ? 80 : 0 } }));
        return;
      }
      if (selectedIds.length === 0) return;

      if ((e.ctrlKey || e.metaKey) && keyLower === 'g') {
        e.preventDefault();
        if (e.shiftKey) handleCadUngroup();
        else handleCadGroup();
        return;
      }
      if (e.key === ']' || e.key === '[') {
        e.preventDefault();
        const mode = e.shiftKey
          ? e.key === ']'
            ? 'front'
            : 'back'
          : e.key === ']'
            ? 'forward'
            : 'backward';
        cadApply((els) => reorderZ(els, selectedIds, mode as never));
        return;
      }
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
        if (commandModeRef.current === 'pan') {
          window.dispatchEvent(new CustomEvent('facade-pan', { detail: {
            dx: e.key === 'ArrowLeft' ? -80 : e.key === 'ArrowRight' ? 80 : 0,
            dy: e.key === 'ArrowUp' ? -80 : e.key === 'ArrowDown' ? 80 : 0 } }));
          return;
        }
        // Exact 1" nudge per press; Shift = 6"; MOVE mode = 6".
        const step = e.shiftKey || commandModeRef.current === 'move' ? 6 : 1;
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
    cleanSheet,
    shortcutsOpen,
    ctxMenu,
    selectedId,
    selectedIds,
    activeElements,
    snapEnabled,
    model,
    handleUndo,
    handleRedo,
    handleDeleteSelected,
    handleDuplicateSelected,
    handleDuplicateElement,
    handleNudgeSelected,
    handleCadGroup,
    handleCadUngroup,
    cadApply,
    paletteOpen, templatesOpen, versionsOpen, shareOpen, moneyOpen,
    orthoRenderOpen, clientPackOpen, detailingOpen, licencesOpen, formulaOpen, compareOpen,
    readOnlyShare, handleSaveProject, handleSwitchSide,
  ]);

  const handleDownloadWatermarkedPng = async () => {
    const svgEl = canvasRef.current?.getSvgElement();
    if (!svgEl) return;
    const url = elevationSvgToObjectUrl(svgEl);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url;
      });
      const rect = svgEl.getBoundingClientRect();
      const w = Math.max(960, Math.round(rect.width)), h = Math.max(680, Math.round(rect.height));
      const canvas = document.createElement('canvas');
      canvas.width = w * 2; canvas.height = h * 2;
      const ctx = canvas.getContext('2d'); if (!ctx) return;
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2); ctx.rotate(-Math.PI / 7);
      ctx.font = `700 ${Math.round(canvas.width / 18)}px sans-serif`;
      ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(15,23,42,0.16)';
      ctx.fillText('Facade Studio — preview', 0, 0);
      ctx.restore();
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${buildExportBasename()}-watermarked.png`;
      a.click(); window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } finally { URL.revokeObjectURL(url); }
  };
  const shareUrl = shareOpen
    ? buildShareUrl({ v: 1, slot: activeSlot, projectInfo, watermark: shareWatermark, rooms })
    : '';

  // Organised ribbon (v17.2): Design / Elements / Materials / Formulas /
  // View-Render / Client-Money / Export — every group visible in a
  // labelled ribbon row, nothing buried in a "More" overflow menu.
  // Materials and Formulas sit early so they are on-screen on phones.
  const openLeftSection = (id: string) =>
    window.dispatchEvent(new CustomEvent('facade-open-section', { detail: id }));
  const exportActions: ToolbarAction[] = [
    { key: 'png', label: 'PNG', fullLabel: 'Download PNG', icon: Download, onClick: () => void handleDownloadPng(), disabled: isExportingPng, primary: true },
    { key: 'svg', label: 'SVG', fullLabel: 'Download SVG', icon: Download, onClick: handleDownloadSvg },
    { key: 'dxf', label: 'DXF', fullLabel: 'Download DXF', icon: Download, onClick: handleDownloadDxf },
    { key: 'glb', label: 'GLB', fullLabel: isExportingGlb ? 'Preparing GLB… (Studio 3D model)' : 'Download GLB for Twinmotion (Studio 3D model)', icon: Box, onClick: handleDownloadGlb, disabled: isExportingGlb },
    { key: 'ifc', label: 'IFC', fullLabel: 'Download IFC for Revit (Link IFC)', icon: Box, onClick: handleDownloadIfc },
    { key: 'skp', label: 'SKP', fullLabel: isExportingSkp ? 'Preparing SKP… (Studio 3D model)' : 'Download for SketchUp Free (.skp) — Studio 3D model', icon: Box, onClick: handleDownloadSkp, disabled: isExportingSkp },
    { key: 'obj', label: 'OBJ', fullLabel: isExportingObj ? 'Preparing OBJ… (Studio 3D model)' : 'Download OBJ + MTL for Blender (Studio 3D model)', icon: Box, onClick: handleDownloadObj, disabled: isExportingObj },
    { key: 'reel', label: reelBusy ? 'Reel…' : 'Reel 9:16', fullLabel: 'Download 9:16 vertical reel video (MP4/WebM, PNG sequence fallback)', icon: Camera, onClick: () => void handleDownloadReel(), disabled: reelBusy },
    { key: 'sheet', label: 'Sheet', fullLabel: 'Sheet export', icon: FileText, onClick: () => setSheetModalOpen(true) },
  ];
  const paletteCommands: PaletteCommand[] = [
    { id: 'draw-plot', label: 'Draw Plot — floor-plan outline editor', run: () => setDrawPlotOpen(true) },
    { id: 'templates', label: 'Open templates gallery', run: () => setTemplatesOpen(true) },
    { id: 'share', label: 'Share read-only link / watermark', run: () => setShareOpen(true) },
    { id: 'versions', label: 'Autosave & versions', run: () => setVersionsOpen(true) },
    { id: 'materials', label: `Materials library (${LIBRARY_MATERIALS.length} materials)`, run: () => openLeftSection('walls') },
    { id: 'elements', label: 'Elements library', run: () => openLeftSection('library') },
    { id: 'formulas', label: 'Formula engine (parameters, constraints, schedule)', run: () => setFormulaOpen(true) },
    { id: 'money', label: 'Pro & payments (disabled — needs your accounts)', run: () => setMoneyOpen(true) },
    { id: 'save', label: 'Save project file', hint: 'Ctrl+S', run: () => { if (!readOnlyShare) void handleSaveProject(); } },
    { id: 'load', label: 'Load project file', run: handleOpenLoadProjectPicker },
    { id: 'new', label: 'New elevation', run: () => setConfirmNewOpen(true) },
    { id: 'undo', label: 'Undo', hint: 'Ctrl+Z', run: handleUndo },
    { id: 'redo', label: 'Redo', hint: 'Ctrl+Y', run: handleRedo },
    { id: 'opt-a', label: 'Switch to Opt A', run: () => handleSwitchOption('A') },
    { id: 'opt-b', label: 'Switch to Opt B', run: () => handleSwitchOption('B') },
    { id: 'side-front', label: 'Show Front elevation', hint: 'Alt+1', run: () => handleSwitchSide('front') },
    { id: 'side-left', label: 'Show Left Side elevation', hint: 'Alt+2', run: () => handleSwitchSide('left') },
    { id: 'side-right', label: 'Show Right Side elevation', hint: 'Alt+3', run: () => handleSwitchSide('right') },
    { id: 'side-rear', label: 'Show Rear elevation', hint: 'Alt+4', run: () => handleSwitchSide('rear') },
    { id: '3d', label: viewMode === '3d' ? 'Back to 2D elevation' : 'Open 3D preview', run: () => setViewMode((v) => (v === '3d' ? '2d' : '3d')) },
    { id: 'studio3dpro', label: 'Open Studio 3D Pro (unified)', run: () => setViewMode('studio3dpro') },
    { id: 'snap', label: `Snap 6 inch: ${snapEnabled ? 'off' : 'on'}`, run: () => setSnapEnabled((v) => !v) },
    { id: 'png', label: 'Export PNG', run: () => void handleDownloadPng() },
    { id: 'png-wm', label: 'Export watermarked PNG', run: () => void handleDownloadWatermarkedPng() },
    { id: 'svg', label: 'Export SVG', run: handleDownloadSvg },
    { id: 'dxf', label: 'Export DXF', run: handleDownloadDxf },
    { id: 'ifc', label: 'Export IFC for Revit', run: handleDownloadIfc },
    { id: 'glb', label: 'Export GLB (Studio 3D model)', run: handleDownloadGlb },
    { id: 'skp', label: 'Export SKP (Studio 3D model)', run: handleDownloadSkp },
    { id: 'obj', label: 'Export OBJ (Studio 3D model)', run: handleDownloadObj },
    { id: 'sheet', label: 'Sheet export (PDF / A3)', run: () => setSheetModalOpen(true) },
    { id: '4side', label: '4-Side sheet', run: () => setFourSideSheetOpen(true) },
    { id: 'render', label: 'Render sheet', run: () => setOrthoRenderOpen(true) },
    { id: 'compare', label: 'Before / after compare slider', run: handleOpenCompare },
    { id: 'reel', label: 'Export reel 9:16 video', run: () => void handleDownloadReel() },
    { id: 'boq', label: 'BOQ / schedule', run: () => setBoqModalOpen(true) },
    { id: 'estimate', label: 'Estimate', run: () => setEstimateOpen(true) },
    { id: 'client-pack', label: 'Client Money Pack', run: handleOpenClientPack },
    { id: 'present', label: 'Client presentation', run: handleOpenPresentation },
    { id: 'colours', label: 'Colour scheme', run: () => setColourSchemeOpen(true) },
    { id: 'detailing', label: 'Detailing sheet', run: () => setDetailingOpen(true) },
    { id: 'reference', label: 'Add reference image', run: handleOpenReferenceImagePicker },
    { id: 'callout', label: 'Add material callout (click facade)', run: () => { setViewMode('2d'); setCalloutMode(true); } },
    { id: 'toggle-theme', label: studioTheme === 'dark' ? 'Light studio chrome' : 'Dark studio chrome', run: () => setStudioTheme((v) => (v === 'dark' ? 'light' : 'dark')) },
    { id: 'about', label: 'About & licences', run: () => setLicencesOpen(true) },
  ];

  // Arrange (align/distribute/match/stack/group/z-order): compact icon
  // section pinned at the top of the right inspector panel (v17.17).
  const arrangeTools = viewMode !== '3d' && selectedIds.length >= 1 ? (
    <CadSelectionToolbar
      count={selectedIds.length}
      grouped={elements.some((el) => selectedIds.includes(el.id) && el.groupId)}
      onAlign={(m) => cadApply((els) => alignElements(els, selectedIds, m, model))}
      onDistribute={(a) => cadApply((els) => distributeElements(els, selectedIds, a, model))}
      onMatchSize={(d) => cadApply((els) => matchElementSize(els, selectedIds, d, model))}
      onStack={handleCadStack}
      onGroup={handleCadGroup}
      onUngroup={handleCadUngroup}
      onZOrder={(m) => cadApply((els) => reorderZ(els, selectedIds, m))}
    />
  ) : null;

  return (
    <div className="min-h-screen lg:h-screen w-full max-w-full overflow-x-hidden lg:overflow-hidden flex flex-col bg-[#E9ECF1] text-slate-900">
      {/* Top bar (brand + File/Edit) over an organised ribbon:
          Design / Elements / Materials / Formulas / View-Render /
          Client-Money / Export. Every group is labelled and visible;
          on phones the ribbon scrolls sideways, Materials + Formulas
          sit early so they are on-screen without hunting. */}
      <header className={`shrink-0 bg-white border-b border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] z-30 flex-col ${cleanSheet ? 'hidden' : 'flex'}`} onClick={() => topMenu && setTopMenu(null)}>
        <div className="fs-topbar h-11 px-2 sm:px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 shrink-0 min-w-0">
            <div className="flex items-center gap-2 pr-2 border-r border-slate-200">
              <FacadeLogo size={28} />
              <div className="fs-brand-text leading-tight hidden xs:block sm:block">
                <span className="text-[13px] font-semibold tracking-tight text-slate-900 block whitespace-nowrap">Facade Studio Pro <span className="text-[10px] font-medium text-slate-400">v17.95</span></span>
                <span className="text-[10px] text-slate-400 font-medium hidden lg:block">by Zeeshan Ahmed</span>
              </div>
            </div>
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button type="button" aria-expanded={topMenu === 'file'} onClick={() => setTopMenu(topMenu === 'file' ? null : 'file')} className="h-8 px-2.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1">File<ChevronDown className="w-3.5 h-3.5 text-slate-400" /></button>
              {topMenu === 'file' && (
                <div className="absolute left-0 top-9 w-52 rounded-lg border border-slate-200 bg-white shadow-lg py-1 z-50 text-xs">
                  <button type="button" onClick={() => { setConfirmNewOpen(true); setTopMenu(null); }} className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700"><FilePlus2 className="w-3.5 h-3.5 text-slate-400" />New elevation</button>
                  <button type="button" onClick={() => { void handleSaveProject(); setTopMenu(null); }} className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center justify-between text-slate-700"><span className="inline-flex items-center gap-2"><Save className="w-3.5 h-3.5 text-slate-400" />Save project</span><span className="text-[10px] text-slate-400 font-mono">Ctrl+S</span></button>
                  <button type="button" onClick={() => { handleOpenLoadProjectPicker(); setTopMenu(null); }} className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700"><FolderOpen className="w-3.5 h-3.5 text-slate-400" />Open project…</button>
                  <div className="my-1 border-t border-slate-100" />
                  <button type="button" onClick={() => { setTemplatesOpen(true); setTopMenu(null); }} className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700"><LayoutTemplate className="w-3.5 h-3.5 text-slate-400" />Templates gallery</button>
                  <button type="button" onClick={() => { openLeftSection('presets'); setTopMenu(null); }} className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700"><LayoutTemplate className="w-3.5 h-3.5 text-slate-400" />Design presets</button>
                  <button type="button" onClick={() => { openLeftSection('project'); setTopMenu(null); }} className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700"><FileText className="w-3.5 h-3.5 text-slate-400" />Project info</button>
                  <button type="button" onClick={() => { setVersionsOpen(true); setTopMenu(null); }} className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700"><History className="w-3.5 h-3.5 text-slate-400" />Version history</button>
                  <button type="button" onClick={() => { setLicencesOpen(true); setTopMenu(null); }} className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700"><Info className="w-3.5 h-3.5 text-slate-400" />About &amp; licences</button>
                </div>
              )}
            </div>
            <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50/70 p-0.5">
              <button type="button" onClick={handleUndo} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo" className="h-7 w-7 rounded inline-flex items-center justify-center text-slate-700 hover:bg-white disabled:text-slate-300"><Undo2 className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={handleRedo} disabled={!canRedo} title="Redo (Ctrl+Y)" aria-label="Redo" className="h-7 w-7 rounded inline-flex items-center justify-center text-slate-700 hover:bg-white disabled:text-slate-300"><Redo2 className="w-3.5 h-3.5" /></button>
            </div>
          </div>
          {/* Side + Option: visible at ALL widths (mobile keeps switcher), scrolls if tight */}
          <div className="fs-side-opt flex items-center gap-2 min-w-0 overflow-x-auto">
            <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200/80 shrink-0" role="tablist" aria-label="Elevation side">
              {([['front','Front'],['left','Left'],['right','Right'],['rear','Rear']] as Array<[FacadeSide,string]>).map(([side,label]) => {
                const isActive = activeSide === side;
                return (
                  <button key={side} type="button" role="tab" aria-selected={isActive} data-side-tab={side} title={`${label} · ${formatFeetToFeetInches(sideWidthsFeet[side])}${(side==='left'||side==='right') && cornerSide===side ? ' · 3D corner' : ''}`} onClick={() => handleSwitchSide(side)} className={`h-7 px-2 sm:px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${isActive ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600 hover:text-slate-900'}`}>
                    <span>{label}</span><span className={`font-mono text-[10px] px-1 rounded ${isActive ? 'bg-blue-50 text-[#1D4ED8]' : 'text-slate-400'}`}>{sideCounts[side]}</span>
                  </button>
                );
              })}
            </div>
            <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200/80 shrink-0" role="group" aria-label="Elevation option slots">
              {OPTION_SLOTS.map((opt) => (
                <button key={opt} type="button" onClick={() => handleSwitchOption(opt)} aria-pressed={activeOption === opt} aria-label={`Switch to elevation option ${opt}`} className={`h-7 px-2 rounded-md text-[11px] font-semibold whitespace-nowrap ${activeOption === opt ? 'bg-white text-[#1D4ED8] shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>Opt {opt}</button>
              ))}
              <button type="button" onClick={handleRequestCopyToOtherOption} title={copiedTarget ? `Copied to Opt ${copiedTarget}` : `Copy Opt ${activeOption} to Opt ${otherOption}`} aria-label={`Copy to Opt ${otherOption}`} className="h-7 w-7 rounded-md inline-flex items-center justify-center text-slate-500 hover:bg-white">{copiedTarget ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}</button>
            </div>
          </div>
          <div className="fs-view-export flex items-center gap-2 shrink-0">
            <div className="fs-view-pill inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200/80">
              <button type="button" onClick={() => setViewMode('2d')} aria-pressed={viewMode==='2d'} className={`h-7 px-2.5 rounded-md text-xs font-semibold ${viewMode === '2d' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}>2D</button>
              <button type="button" onClick={() => setViewMode('3d')} aria-pressed={viewMode==='3d'} className={`h-7 px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 ${viewMode === '3d' ? 'bg-[#1D4ED8] text-white shadow-xs' : 'text-slate-600'}`}><Box className="w-3.5 h-3.5" />3D</button>
              <button type="button" onClick={() => setViewMode('studio3d')} aria-pressed={viewMode==='studio3d'} title="Studio 3D — Enscape-style viewport" className={`h-7 px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 ${viewMode === 'studio3d' ? 'bg-amber-500 text-white shadow-xs' : 'text-slate-600'}`}><Sparkles className="w-3.5 h-3.5" />Studio 3D</button>
              <button type="button" onClick={() => setViewMode('studio3dpro')} aria-pressed={viewMode==='studio3dpro'} title="Studio 3D Pro — unified old 3D + Studio 3D: AO, HDRI sky, landscape, premium trim, exports" className={`h-7 px-2.5 rounded-md text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap ${viewMode === 'studio3dpro' ? 'bg-gradient-to-r from-amber-500 to-blue-700 text-white shadow-xs' : 'text-slate-700'}`}><Sparkles className="w-3.5 h-3.5" /><span className="hidden sm:inline">Studio&nbsp;</span>3D Pro</button>
            </div>
            <button type="button" onClick={() => setStudioTheme((v) => (v === 'dark' ? 'light' : 'dark'))} title={studioTheme === 'dark' ? 'Switch to light studio chrome' : 'Switch to dark studio chrome'} aria-label="Toggle studio theme" aria-pressed={studioTheme === 'dark'} className="fs-theme-btn h-8 w-8 rounded-md border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900 inline-flex items-center justify-center transition-colors shrink-0">{studioTheme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" /> : <Moon className="w-3.5 h-3.5" aria-hidden="true" />}</button>
            <button type="button" onClick={() => setPaletteOpen(true)} title="Command palette (Ctrl+K)" className="hidden sm:inline-flex h-8 px-2 rounded-md border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600 hover:bg-slate-100 items-center gap-1"><Command className="w-3 h-3" /><span className="font-mono text-[10px]">Ctrl K</span></button>
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button type="button" aria-expanded={topMenu === 'export'} onClick={() => setTopMenu(topMenu === 'export' ? null : 'export')} className="h-8 px-3 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#1E40AF]"><Download className="w-3.5 h-3.5" /><span className="hidden sm:inline">Export</span><ChevronDown className="w-3.5 h-3.5 opacity-80" /></button>
              {topMenu === 'export' && (
                <div className="absolute right-0 top-9 w-56 rounded-lg border border-slate-200 bg-white shadow-xl py-1.5 z-50 text-xs">
                  <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Images &amp; Sheets</div>
                  {exportActions.map((a) => (
                    <button key={a.key} type="button" disabled={a.disabled} onClick={() => { a.onClick(); setTopMenu(null); }} className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center justify-between text-slate-700 disabled:opacity-45">
                      <span className="inline-flex items-center gap-2"><a.icon className="w-3.5 h-3.5 text-slate-400" />{a.fullLabel.replace(/^Download /, '')}</span><span className="font-mono text-[10px] text-slate-400">{a.label}</span>
                    </button>
                  ))}
                  <button type="button" onClick={() => { void handleDownloadWatermarkedPng(); setTopMenu(null); }} className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center justify-between text-slate-700"><span className="inline-flex items-center gap-2"><Download className="w-3.5 h-3.5 text-slate-400" />Watermarked PNG</span><span className="font-mono text-[10px] text-slate-400">PNG</span></button>
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="fs-ribbon px-2 sm:px-3 border-t border-slate-100 bg-slate-50/75 flex items-center justify-between gap-2 overflow-x-auto">
          <nav aria-label="Studio tools" className="fs-ribbon-nav flex items-center gap-1 py-1">
            {[
              { label: 'Draw Plot', icon: Grid3X3, onClick: () => setDrawPlotOpen(true) },
              { label: 'Elements', icon: Shapes, onClick: () => openLeftSection('library') },
              { label: 'Layers', icon: Layers, onClick: () => openLeftSection('layers') },
              { label: 'Materials', icon: Palette, onClick: () => openLeftSection('walls') },
              { label: 'Formulas', icon: Sigma, onClick: () => setFormulaOpen(true) },
              { label: 'Render Sheet', icon: Camera, onClick: () => setOrthoRenderOpen(true) },
              { label: '4-Side', icon: Grid2X2, onClick: () => setFourSideSheetOpen(true) },
              { label: 'Detailing', icon: Ruler, onClick: () => setDetailingOpen(true) },
              { label: 'Compare', icon: Columns2, onClick: handleOpenCompare },
              { label: 'Colours', icon: Palette, onClick: () => setColourSchemeOpen(true) },
              { label: 'Reference', icon: ImagePlus, onClick: handleOpenReferenceImagePicker },
              { label: 'Callout', icon: Tag, onClick: () => { setViewMode('2d'); setCalloutMode((v) => !v); } },
            ].map((item) => (
              <button key={item.label} type="button" onClick={item.onClick} aria-pressed={item.label === 'Callout' ? calloutMode : undefined} title={item.label === 'Callout' ? 'Callout: click facade to drop a note, drag dot/label, double-click to edit' : item.label} className={`h-7 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${item.label === 'Callout' && calloutMode ? 'bg-[#1D4ED8] text-white' : 'text-slate-600 hover:bg-white hover:text-slate-900'}`}><item.icon className="w-3.5 h-3.5" /><span>{item.label}</span></button>
            ))}
          </nav>
          <nav aria-label="Client tools" className="fs-ribbon-nav flex items-center gap-1 shrink-0 pl-2 border-l border-slate-200 py-1">
            {[
              { label: 'BOQ', icon: ClipboardList, onClick: () => setBoqModalOpen(true) },
              { label: 'Estimate', icon: Calculator, onClick: () => setEstimateOpen(true) },
              { label: 'Present', icon: Presentation, onClick: handleOpenPresentation },
              { label: 'Client Pack', icon: Presentation, onClick: handleOpenClientPack },
              { label: 'Share', icon: Share2, onClick: () => setShareOpen(true) },
              { label: 'Pro / Money', icon: Wallet, onClick: () => setMoneyOpen(true) },
            ].map((item) => (
              <button key={item.label} type="button" onClick={item.onClick} className="h-7 px-2 rounded-md text-[11px] font-medium text-slate-700 hover:bg-white hover:text-[#1D4ED8] inline-flex items-center gap-1.5 whitespace-nowrap"><item.icon className="w-3.5 h-3.5 text-slate-500" /><span>{item.label}</span></button>
            ))}
          </nav>
        </div>
      </header>
      {autosaveFailed && (
        <div role="alert" className="shrink-0 bg-red-600 text-white text-xs font-semibold px-3 py-1.5 text-center">
          Autosave failed — storage full. Your latest changes are NOT saved in this browser. Export or save the project file now.
        </div>
      )}

      {/* Main Workspace: Laptop-first multi-column split, single-column stack on phones */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 min-w-0">
        {/* Center Elevation Canvas (first on narrow screens so drawing is immediately visible) */}
        <main
          className="order-1 lg:order-2 flex-none lg:flex-1 min-w-0 min-h-0 h-[68dvh] sm:h-[70dvh] lg:h-auto overflow-hidden p-0.5 lg:p-1 flex flex-col gap-0.5"
          onContextMenu={(e) => { e.preventDefault(); setCtxMenu({ x: e.clientX, y: e.clientY }); }}
          onPointerMove={(e) => {
            const node = cursorCoordsTextRef.current;
            if (!node) return;
            const c = canvasRef.current?.clientToElevation(e.clientX, e.clientY);
            node.textContent = c?.insideCanvas
              ? `X ${formatInches(Math.round(c.xInches))} · Y ${formatInches(Math.round(c.yInches))}`
              : 'X — · Y —';
          }}
          onPointerLeave={() => {
            if (cursorCoordsTextRef.current) cursorCoordsTextRef.current.textContent = 'X — · Y —';
          }}
        >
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

          {readOnlyShare && (
            <div className="rounded-md border border-blue-300 bg-blue-50 px-3 py-2 text-[12px] text-blue-900" role="note">
              <b>Read-only shared design.</b> You can switch sides and zoom, but editing is blocked
              and nothing here overwrites saved work in this browser.
              <a className="ml-2 underline font-semibold" href={window.location.pathname}>Open Facade Studio to design your own</a>
            </div>
          )}
          <PlanLinkPanel
            sideWidthsFeet={sideWidthsFeet}
            activeSide={activeSide}
            elements={elements}
            selectedId={selectedId}
            upperFloors={upperFloors}
            rooms={rooms}
            readOnly={readOnlyShare}
            onSwitchSide={handleSwitchSide}
            onSelectElement={(id, side) => { if (side !== activeSide) handleSwitchSide(side); setSelectedIds([id]); }}
            onRoomsChange={handleRoomsChange}
          />
          <div className="relative flex-1 min-h-0 flex flex-col">
            {(readOnlyShare || watermarkPreview) && shareWatermark && (
              <WatermarkOverlay text="Facade Studio — preview" />
            )}
            <ElevationCanvas
              ref={canvasRef}
              side={activeSide}
              model={model}
              parapetStyle={parapetStyle}
            parapetColors={parapetColors}
              elements={activeElements}
              floorColors={floorColors}
              floorFinishes={floorFinishes}
              floorMaterials={floorMaterials}
              selectedId={selectedId}
              selectedIds={selectedIds}
              snapEnabled={snapEnabled}
              projectTitle={projectInfo.projectName.trim() || 'Contemporary Facade'}
              hiddenLayers={hiddenLayers}
              lockedLayers={lockedLayers}
              measureMode={measureMode}
              measurePoints={measurePoints}
              onMeasurePoint={handleMeasurePoint}
              calloutMode={calloutMode}
              customCallouts={activeCallouts}
              gridLinesInches={activeGridLines}
              onAddCallout={handleAddCallout}
              onUpdateCallout={handleUpdateCallout}
              onDeleteCallout={handleDeleteCallout}
              onUpdateGridLines={handleUpdateGridLines}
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
              onMarqueeSelect={handleMarqueeSelect}
              onSelectFloor={setActiveFloorIndex}
              onBeginHistoryBatch={handleBeginHistoryBatch}
              onUpdateElement={handleUpdateElement}
            />
            {/* Arrange tools live in the right panel (v17.17) — no floating ribbon over canvas */}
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
                floorMaterials={floorMaterials}
                parapetStyle={parapetStyle}
            parapetColors={parapetColors}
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
              />
              </React.Suspense>
            )}
            {(viewMode === 'studio3d' || viewMode === 'studio3dpro') && (
              <React.Suspense fallback={<div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0F131A] text-sm font-medium text-slate-300" role="status">Loading {viewMode === 'studio3dpro' ? 'Studio 3D Pro' : 'Studio 3D'}…</div>}>
                <ArchViewport3D key={viewMode} variant={viewMode === 'studio3dpro' ? 'pro' : 'studio'} model={frontModel} elements={elements} floorColors={floorColors} floorFinishes={floorFinishes} floorMaterials={floorMaterials} parapetStyle={parapetStyle} parapetColors={parapetColors} sideWidthsFeet={sideWidthsFeet} cornerSide={cornerSide} projectName={projectInfo.projectName} objExportRequest={objExportRequest} onObjExported={() => { setIsExportingObj(false); setObjExportRequest(0); }} glbFileName={glbFileName} glbExportRequest={glbExportRequest} onGlbExported={() => { setIsExportingGlb(false); setGlbExportRequest(0); }} skpFileName={skpFileName} skpExportRequest={skpExportRequest} onSkpExported={() => { setIsExportingSkp(false); setSkpExportRequest(0); }} onClose={() => setViewMode('2d')} />
              </React.Suspense>
            )}
          </div>
        </main>

        {/* Right-Hand Inspector: multi-select panel when 2+ selected, single panel otherwise */}
        {!cleanSheet && !rightCollapsed && selectedIds.length > 1 && (
          <div className="order-2 lg:order-3 flex flex-col lg:h-full w-full lg:w-[264px] xl:w-[276px] shrink-0 bg-white lg:border-l border-slate-200 [&>aside]:flex-1 [&>aside]:min-h-0 [&>aside]:lg:w-full [&>aside]:xl:w-full [&>aside]:lg:border-l-0">
            {arrangeTools}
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
        {!cleanSheet && !rightCollapsed && selectedIds.length <= 1 && selectedElement && (() => {
          const selectedIndex = elements.findIndex(
            (el) => el.id === selectedElement.id
          );
          const canBringForward =
            selectedIndex >= 0 && selectedIndex < elements.length - 1;
          const canSendBackward = selectedIndex > 0;
          return (
            <div className="order-2 lg:order-3 flex flex-col lg:h-full w-full lg:w-[264px] xl:w-[276px] shrink-0 bg-white lg:border-l border-slate-200 [&>aside]:flex-1 [&>aside]:min-h-0 [&>aside]:lg:w-full [&>aside]:xl:w-full [&>aside]:lg:border-l-0">
              {arrangeTools}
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

        {/* Collapsed icon rails: panels fold to a slim rail so the
            canvas takes the full middle; every group stays one tap away */}
        {!cleanSheet && leftCollapsed && (
          <div className="order-3 lg:order-1 hidden lg:flex flex-col items-center gap-1 w-10 shrink-0 bg-white border-r border-slate-200 py-2" aria-label="Collapsed left panel">
            {([
              ['Design presets', LayoutTemplate, () => { setLeftCollapsed(false); openLeftSection('presets'); }],
              ['Elements library', Shapes, () => { setLeftCollapsed(false); openLeftSection('library'); }],
              ['Materials library', Palette, () => { setLeftCollapsed(false); openLeftSection('walls'); }],
              ['Formula engine', Sigma, () => setFormulaOpen(true)],
              ['Expand left panel', PanelLeft, () => setLeftCollapsed(false)],
            ] as Array<[string, typeof Shapes, () => void]>).map(([label, Icon, run]) => (
              <button key={label} type="button" onClick={run} title={label} aria-label={label} className="h-8 w-8 rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]">
                <Icon className="w-4 h-4" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        {!cleanSheet && rightCollapsed && (
          <div className="order-2 lg:order-3 hidden lg:flex flex-col items-center gap-1 w-10 shrink-0 bg-white border-l border-slate-200 py-2" aria-label="Collapsed right panel">
            <button type="button" onClick={() => setRightCollapsed(false)} title={selectedIds.length >= 1 ? 'Expand inspector + Arrange tools' : 'Expand inspector panel'} aria-label="Expand inspector panel" className="h-8 w-8 rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]">
              <PanelRight className="w-4 h-4" aria-hidden="true" />
            </button>
            {selectedIds.length >= 1 && (
              <span className="text-[10px] font-bold text-[#1D4ED8]" title={`${selectedIds.length} selected — Arrange tools inside inspector`}>
                {selectedIds.length}
              </span>
            )}
          </div>
        )}

        {/* Left Panel: accordion — Presets, Element Library, Layers, ... */}
        <div className={`order-3 lg:order-1 lg:h-full flex-col overflow-y-auto ${cleanSheet || leftCollapsed ? 'hidden' : 'flex'}`}>
          <ControlPanel
            plotWidthFeet={plotWidthFeet}
            frontWidthFeet={sideWidthsFeet.front}
            depthFeet={Math.max(sideWidthsFeet.left, sideWidthsFeet.right)}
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
            buildingGeometry={buildingGeometry}
            onBuildingGeometryChange={handleBuildingGeometryChange}
            parapetStyle={parapetStyle}
            parapetColors={parapetColors}
            onParapetStyleChange={handleParapetStyleChange}
            onParapetColorsChange={handleParapetColorsChange}
            model={model}
            floorColors={floorColors}
            floorFinishes={floorFinishes}
            floorMaterials={floorMaterials}
            onFloorLibraryMaterialChange={handleFloorLibraryMaterialChange}
            activeFloorIndex={activeFloorIndex}
            onSelectFloor={setActiveFloorIndex}
            onFloorColorChange={handleFloorColorChange}
            onFloorFinishChange={handleFloorFinishChange}
            onFloorMaterialChange={handleFloorMaterialChange}
            onLibraryItemPointerDown={handleLibraryItemPointerDown}
            onLibraryItemActivate={handleLibraryItemActivate}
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

      {/* Status bar: snap / coords / autosave / panels / clean sheet */}
      <footer className="shrink-0 h-7 px-2 sm:px-3 bg-white border-t border-slate-200 flex items-center gap-3 text-[11px] text-slate-600 overflow-x-auto whitespace-nowrap" aria-label="Status bar">
        <button type="button" onClick={() => setLeftCollapsed((v) => !v)} aria-label="Toggle left panel" title="Toggle left panel" className="inline-flex items-center gap-1 hover:text-slate-900">
          <PanelLeft className="w-3.5 h-3.5" aria-hidden="true" />{leftCollapsed ? 'Show' : 'Hide'}
        </button>
        <button type="button" onClick={() => setRightCollapsed((v) => !v)} aria-label="Toggle right panel" title="Toggle right panel" className="inline-flex items-center gap-1 hover:text-slate-900">
          <PanelRight className="w-3.5 h-3.5" aria-hidden="true" />{rightCollapsed ? 'Show' : 'Hide'}
        </button>
        <button type="button" onClick={() => setSnapEnabled((v) => !v)} aria-pressed={snapEnabled} className={`inline-flex items-center gap-1 font-medium ${snapEnabled ? 'text-[#1D4ED8]' : 'text-slate-400'}`}>
          <Magnet className="w-3.5 h-3.5" aria-hidden="true" />Snap 6&quot;
        </button>
        <button type="button" onClick={() => setCompoundZoneEnabled((v) => !v)} aria-pressed={compoundZoneEnabled} className={`inline-flex items-center gap-1 font-medium ${compoundZoneEnabled ? 'text-[#1D4ED8]' : 'text-slate-400'}`}>
          <Fence className="w-3.5 h-3.5" aria-hidden="true" />Compound
        </button>
        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
          <MousePointer2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span ref={cursorCoordsTextRef}>X — · Y —</span>
        </span>
        <span className="hidden sm:inline capitalize">{activeSide} · {activeElements.length} elements</span>
        {autosaveFailed ? (
          <span className="inline-flex items-center gap-1 font-semibold text-red-700" role="alert">
            Autosave failed — storage full
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-slate-500">
            <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            {autosavedAt ? `Autosaved ${new Date(autosavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : 'Autosave on'}
          </span>
        )}
        <span className="inline-flex items-center gap-1.5 min-w-0">
          
          <input aria-label="Command line" value={commandLine} placeholder="Cmd (M, C, REC, FM…)"
            onChange={(e) => setCommandLine(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { runCommand(commandLine); setCommandLine(''); }
              if (e.key === 'Escape') { setCommandLine(''); (e.target as HTMLInputElement).blur(); }
            }}
            className="h-5 w-24 rounded border border-slate-300 px-1.5 font-mono text-[11px] uppercase" />
          <span className="truncate text-slate-500" role="status">{commandMsg}</span>
        </span>
        <span className="flex-1" />
        <button type="button" onClick={() => setShortcutsOpen(true)} className="inline-flex items-center gap-1 hover:text-slate-900">
          <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />Shortcuts ?
        </button>
        <button type="button" onClick={() => setCleanSheet((v) => !v)} className="inline-flex items-center gap-1 font-medium hover:text-slate-900">
          {cleanSheet ? <Minimize className="w-3.5 h-3.5" aria-hidden="true" /> : <Maximize className="w-3.5 h-3.5" aria-hidden="true" />}
          {cleanSheet ? 'Exit clean sheet (Esc)' : 'Clean sheet'}
        </button>
      </footer>

      {compareOpen && (
        <CompareSliderModal
          beforeUrl={compareBefore} afterUrl={compareAfter}
          beforeLabel="Before · Opt A" afterLabel="After · Opt B"
          onCaptureBefore={() => captureCompare('before')}
          onCaptureAfter={() => captureCompare('after')}
          onClose={() => setCompareOpen(false)}
        />
      )}

      {/* Shortcuts overlay */}
      {shortcutsOpen && (
        <div className="fixed inset-0 z-[70] bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-label="Keyboard shortcuts" onClick={() => setShortcutsOpen(false)}>
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-5" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-sm font-semibold text-slate-900 mb-3 inline-flex items-center gap-2">
              <Keyboard className="w-4 h-4" aria-hidden="true" />Keyboard shortcuts
            </h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs text-slate-700">
              {[
                ['M / C / E', 'Move (arrows 6") / Copy / Erase selected'],
                ['R / S / MI / O', 'Rotate 90° / Scale +10% / Mirror / Offset copy 12"'],
                ['L / REC / A', 'Line-measure / Rectangle panel / Arch window'],
                ['T / D / H', 'Text plaque / Dimension-measure / Hatch-materials'],
                ['Z / F / P', 'Zoom in / Fit / Pan (arrows scroll)'],
                ['2 / 3', '2D elevation / 3D preview'],
                ['Space / Esc', 'Cycle select element / Cancel mode + deselect'],
                ['W / DR / B', 'Window marquee select / Door / Balcony'],
                ['G / SL / MT / FM', 'Group / Slider / Match size / Formula engine'],
                ['Ctrl+S / Z / Y / P', 'Save / Undo / Redo / Print sheet'],
                ['Command line', 'Type MI, REC, DR, SL, MT, FM + Enter (footer)'],
                ['Ctrl+K / Ctrl+D', 'Command palette / Duplicate'],
                ['Delete / Arrows', 'Delete / Nudge 1" (Shift = 6")'],
                ['[ / ] · Alt+1–4 · ?', 'Z-order · Front/Left/Right/Rear · This overlay'],
              ].map(([k, v]) => (
                <React.Fragment key={k}>
                  <dt className="font-mono font-semibold text-slate-900">{k}</dt><dd>{v}</dd>
                </React.Fragment>
              ))}
            </dl>
            <button type="button" onClick={() => setShortcutsOpen(false)} className="mt-4 h-8 px-3 rounded-md bg-[#1D4ED8] text-white text-xs font-semibold">Done</button>
          </div>
        </div>
      )}

      {/* Right-click canvas menu */}
      {ctxMenu && (
        <div className="fixed inset-0 z-[70]" onClick={() => setCtxMenu(null)} onContextMenu={(e) => { e.preventDefault(); setCtxMenu(null); }}>
          <div
            role="menu" aria-label="Canvas menu"
            className="absolute bg-white rounded-lg shadow-xl border border-slate-200 py-1 w-52 text-xs text-slate-800"
            style={{ left: Math.min(ctxMenu.x, window.innerWidth - 220), top: Math.min(ctxMenu.y, window.innerHeight - 260) }}
            onClick={(e) => e.stopPropagation()}
          >
            {[
              ...(selectedId ? [
                { label: 'Duplicate', run: () => handleDuplicateElement(selectedId) },
                { label: 'Bring forward', run: () => handleBringForwardElement(selectedId) },
                { label: 'Delete', run: () => handleDeleteElement(selectedId) },
              ] : []),
              { label: snapEnabled ? 'Snap off' : 'Snap on', run: () => setSnapEnabled((v) => !v) },
              { label: leftCollapsed ? 'Show panels' : 'Collapse panels', run: () => { const v = !leftCollapsed; setLeftCollapsed(v); setRightCollapsed(v); } },
              { label: 'Clean sheet mode', run: () => setCleanSheet(true) },
              { label: 'Keyboard shortcuts (?)', run: () => setShortcutsOpen(true) },
            ].map((item) => (
              <button key={item.label} type="button" role="menuitem"
                className="w-full text-left px-3 py-1.5 hover:bg-slate-100"
                onClick={() => { item.run(); setCtxMenu(null); }}>
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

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
        onDownloadPdf={handleDownloadVectorPdfSheet}
        onClose={() => setSheetModalOpen(false)}
      />

      {/* 4-Side Elevation & Elevation + Floor Plan Presentation Composer */}
      <FourSideSheetModal
        open={fourSideSheetOpen}
        sideWidthsFeet={sideWidthsFeet}
        upperFloors={upperFloors}
        buildingGeometry={buildingGeometry}
        parapetStyle={parapetStyle}
            parapetColors={parapetColors}
        floorColors={floorColors}
        floorFinishes={floorFinishes}
        floorMaterials={floorMaterials}
        elements={elements}
        datumSettings={datumSettings}
        projectInfo={projectInfo}
        customCallouts={activeSlot.customCallouts}
        gridLinesInches={activeSlot.gridLinesInches}
        onClose={() => setFourSideSheetOpen(false)}
      />

      <OrthoRenderSheetModal
        open={orthoRenderOpen}
        model={frontModel}
        elements={elements}
        initialSide={activeSide}
        cornerSide={cornerSide}
        sideWidthsFeet={sideWidthsFeet}
        floorColors={floorColors}
        floorFinishes={floorFinishes}
        floorMaterials={floorMaterials}
        parapetStyle={parapetStyle}
            parapetColors={parapetColors}
        projectName={projectInfo.projectName}
        onClose={() => setOrthoRenderOpen(false)}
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
            parapetColors={parapetColors}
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

      <DrawPlotEditor open={drawPlotOpen} onClose={() => setDrawPlotOpen(false)} frontWidthFeet={sideWidthsFeet.front} depthFeet={Math.max(sideWidthsFeet.left, sideWidthsFeet.right)} upperFloors={upperFloors} geometry={buildingGeometry} onGeometryChange={handleBuildingGeometryChange} onPlotSizeChange={(w,d)=>updateActiveSlot((slot)=>({...slot,plotWidthFeet:w,sideWidthsFeet:{front:w,rear:w,left:d,right:d}}))} />
        <LicencesModal open={licencesOpen} onClose={() => setLicencesOpen(false)} />
      <FormulaPanel open={formulaOpen} state={formulaState}
        windowCount={elements.filter((el) => FORMULA_CAT[el.kind] === 'windows').length}
        openingSqFt={elements.filter((el) => FORMULA_CAT[el.kind] === 'windows' || FORMULA_CAT[el.kind] === 'doors').reduce((sum, el) => sum + (el.widthInches * el.heightInches) / 144, 0)}
        onChange={(s) => { setFormulaState(s); saveFormulaState(s); }}
        onApply={handleApplyFormulas} onClose={() => setFormulaOpen(false)} />

      {paletteOpen && <CommandPalette commands={paletteCommands} onClose={() => setPaletteOpen(false)} />}
      {templatesOpen && (
        <TemplatesGallery userPresets={userPresets} onClose={() => setTemplatesOpen(false)}
          onApplyStarter={handleRequestPreset} onApplyUser={handleRequestUserPreset} />
      )}
      {versionsOpen && (
        <VersionsModal versions={versions} autosavedAt={autosavedAt}
          onClose={() => setVersionsOpen(false)}
          onSaveNow={() => setVersions((prev) => addVersion(prev, activeSlot, `Manual version Opt ${activeOption}`)[0])}
          onRestore={(v) => { setVersionsOpen(false); setPendingRestore(v); }}
          onDelete={(id) => setVersions((prev) => deleteVersion(prev, id))} />
      )}
      {shareOpen && (
        <ShareModal shareUrl={shareUrl} watermark={shareWatermark}
          onWatermarkChange={(v) => { setShareWatermark(v); setWatermarkPreview(v); }}
          onDownloadWatermarkedPng={() => void handleDownloadWatermarkedPng()}
          onClose={() => setShareOpen(false)} />
      )}
      {moneyOpen && <MoneyModal onClose={() => setMoneyOpen(false)} />}
      <ConfirmModal
        open={pendingRestore !== null}
        title="Restore this version?"
        description={pendingRestore ? `Current Opt ${activeOption} is first saved as a version, then replaced by "${pendingRestore.label}" from ${new Date(pendingRestore.createdAt).toLocaleString()} (${pendingRestore.slot.elements.length} elements).` : ''}
        confirmLabel="Restore version"
        onConfirm={() => {
          if (pendingRestore) {
            setVersions((prev) => addVersion(prev, activeSlot, `Before restore Opt ${activeOption}`)[0]);
            applySlotState(pendingRestore.slot);
          }
          setPendingRestore(null);
        }}
        onCancel={() => setPendingRestore(null)}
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
          floorMaterials={floorMaterials}
          parapetStyle={parapetStyle}
            parapetColors={parapetColors}
          datumSettings={datumSettings}
          projectInfo={projectInfo}
          activeSide={activeSide}
          cornerSide={cornerSide}
          sideWidthsFeet={sideWidthsFeet}
          customCallouts={activeSlot.customCallouts}
          gridLinesInches={activeSlot.gridLinesInches}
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
