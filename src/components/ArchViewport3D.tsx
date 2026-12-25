import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  Camera,
  Check,
  ChevronDown,
  Download,
  Moon,
  Palette,
  RotateCcw,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Upload,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  type ElevationModel,
  type ParapetStyle,
  type WallFinish,
  formatFeetToFeetInches,
  formatInches,
} from '../lib/elevation';
import {
  type ElementKind,
  type FacadeElement,
  type FacadeSide,
  getElementDefinition,
} from '../lib/elements';
import type { FloorMaterialAssignment } from '../lib/materialLibrary';
import type { ParapetColors } from '../lib/parapetDesigns';
import {
  type ArchAoMode,
  readStoredAoMode,
  readStoredHdriEnabled,
  storeAoMode,
  storeHdriEnabled,
} from '../lib/archRenderPrefs';
import {
  ARCH_SUN_SYNC_EVENT,
  type ArchSunSettings,
  readStoredSunSettings,
} from '../lib/archDepthEngine';
import type {
  ArchCameraPreset,
  ThreeStudioMode,
} from '../lib/archThreeStudioModes';
import { ArchThreeStudioToolbar } from './ArchThreeStudioToolbar';
import {
  VENDOR_TEXTURES_CHANGED_EVENT,
  vendorDbAll,
  vendorDbDelete,
  vendorDbPut,
  type VendorTextureRecord,
} from '../lib/vendorProject';
import {
  VENDOR_SLOTS,
  applyVendorRecord,
  buildingDepthFt,
  clearVendorSlotTextures,
  updateVendorSlotMeta,
  vendorTextureFromDataUrl,
} from '../engine3d/archGeometryKernel';
import {
  ArchStudioEngine,
  type CameraHudSnapshot,
  type EngineLookMode,
  type SheetRenderVariant,
  type SketchUpStyleMode,
  type ViewportCameraPreset,
} from '../engine3d/ArchStudioEngine';
import {
  ArchInteractionController,
  type EditHudState,
} from '../engine3d/ArchInteractionController';
import {
  type RenderModeHandoffSession,
  beginRenderModeHandoff,
  endRenderModeHandoff,
  exportEngineHighResPng,
  exportEngineStudioPng,
  exportEngineToGlb,
  exportEngineToSkp,
} from '../engine3d/ArchExportBridge';

const RenderMode = React.lazy(() =>
  import('./RenderMode').then((m) => ({ default: m.RenderMode }))
);

export interface ArchViewport3DProps {
  /** Front elevation model. */
  model: ElevationModel;
  elements: readonly FacadeElement[];
  /** Side being designed (Ortho shows this side). */
  activeSide?: FacadeSide;
  /** Side combined with Front at the corner. */
  cornerSide?: 'left' | 'right';
  sideWidthsFeet?: Record<FacadeSide, number>;
  floorColors: Record<number, string>;
  floorFinishes?: Record<number, WallFinish>;
  floorMaterials?: Record<number, FloorMaterialAssignment>;
  parapetStyle?: ParapetStyle;
  parapetColors?: ParapetColors;
  projectName?: string;
  onClose: () => void;
  /** File name for Twinmotion GLB download. */
  glbFileName?: string;
  /** Export-menu GLB request counter from App. */
  glbExportRequest?: number;
  onGlbExported?: () => void;
  /** File name for SketchUp Free .skp download. */
  skpFileName?: string;
  /** Export-menu SketchUp request counter from App. */
  skpExportRequest?: number;
  onSkpExported?: () => void;
  /** Embedded mode (Detailing Sheet / Ortho Render Sheet): hides full-screen chrome. */
  embedded?: boolean;
  /** Ortho Render Sheet mode: real-geometry Photoreal / Clay / Path Traced. */
  sheetRenderMode?: SheetRenderVariant;
  sheetCamera?: 'ortho' | 'hero';
  onSheetRasterFallback?: () => void;
  sheetFileBase?: string;
  /** Controlled AO depth toggle (Render Sheet); undefined = viewport owns toggle. */
  aoEnabled?: boolean;
  aoMode?: ArchAoMode;
  hdriEnabled?: boolean;
  /** Interactive 3D selection & editing (shared with 2D & Undo history). */
  selectedId?: string | null;
  onSelectElement?: (id: string | null) => void;
  onMoveElement?: (id: string, xInches: number, yInches: number) => void;
  onUpdateElement?: (
    id: string,
    patch: Partial<FacadeElement>,
    options?: { skipHistory?: boolean }
  ) => void;
  onBeginHistoryBatch?: () => void;
  /** Library drag over 3D wall + click-to-place arming. */
  libraryDrag?: { kind: ElementKind; clientX: number; clientY: number } | null;
  onLibraryGhost?: (placement: Omit<FacadeElement, 'id'> | null) => void;
  armedKind?: ElementKind | null;
  onPlaceElement?: (placement: Omit<FacadeElement, 'id'>) => void;
  onCancelArm?: () => void;
}

const SIDE_LABEL: Record<FacadeSide, string> = {
  front: 'Front',
  left: 'Left Side',
  right: 'Right Side',
  rear: 'Rear',
};

const CAMERA_MENU_ITEMS: Array<{
  id: ViewportCameraPreset;
  label: string;
  desc: string;
}> = [
  { id: 'corner', label: 'Corner', desc: 'hero corner' },
  { id: 'street', label: 'Street', desc: 'low street view' },
  { id: 'front', label: 'Front', desc: 'straight front' },
  { id: 'ortho', label: 'Ortho', desc: 'exact 1:1 elevation' },
  { id: 'aerial', label: 'Aerial', desc: 'from above' },
];

const TIME_PRESETS = [
  { label: 'Morning', hour: 9.2, icon: Sunrise },
  { label: 'Midday', hour: 12.2, icon: Sun },
  { label: 'Golden', hour: 17.5, icon: Sunset },
  { label: 'Dusk', hour: 19.3, icon: Moon },
] as const;

function formatHour(h: number): string {
  const hrs = Math.floor(h);
  const mins = Math.round((h - hrs) * 60);
  const suffix = hrs >= 12 ? 'PM' : 'AM';
  const h12 = hrs % 12 === 0 ? 12 : hrs % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${suffix}`;
}

export function ArchViewport3D({
  model,
  elements,
  activeSide = 'front',
  cornerSide = 'left',
  sideWidthsFeet,
  floorColors,
  floorFinishes,
  floorMaterials,
  parapetStyle = 'simple',
  parapetColors,
  projectName,
  onClose,
  glbFileName,
  glbExportRequest = 0,
  onGlbExported,
  skpFileName,
  skpExportRequest = 0,
  onSkpExported,
  embedded = false,
  sheetRenderMode = null,
  sheetCamera = 'ortho',
  onSheetRasterFallback,
  sheetFileBase,
  aoEnabled,
  aoMode: aoModeProp,
  hdriEnabled: hdriEnabledProp,
  selectedId = null,
  onSelectElement,
  onMoveElement,
  onUpdateElement,
  onBeginHistoryBatch,
  libraryDrag = null,
  onLibraryGhost,
  armedKind = null,
  onPlaceElement,
  onCancelArm,
}: ArchViewport3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ArchStudioEngine | null>(null);
  const interactionRef = useRef<ArchInteractionController | null>(null);

  const initialPreset: ViewportCameraPreset = sheetRenderMode
    ? sheetCamera === 'hero'
      ? 'corner'
      : 'ortho'
    : 'corner';

  // Camera & HUD
  const [preset, setPreset] = useState<ViewportCameraPreset>(initialPreset);
  const [hud, setHud] = useState<CameraHudSnapshot>({
    az: -30,
    el: 5,
    zoom: 1,
    fps: 0,
  });

  // Look, Lighting & Post-Processing state
  const [look, setLook] = useState<EngineLookMode>(
    sheetRenderMode === 'clay' ? 'clay' : 'photoreal'
  );
  const [forceExactColour, setForceExactColour] = useState(false);
  const [suStyle, setSuStyle] = useState<SketchUpStyleMode>('textures');
  const [aoOn, setAoOn] = useState(true);
  const [aoMode, setAoMode] = useState<ArchAoMode>(() => readStoredAoMode());
  const [hdriOn, setHdriOn] = useState<boolean>(() => readStoredHdriEnabled());
  const [bloomEnabled, setBloomEnabled] = useState(true);
  const [timeOfDay, setTimeOfDay] = useState(10.6);
  const [sunAzimuthDeg, setSunAzimuthDeg] = useState(-36);
  const [syncRealSun, setSyncRealSun] = useState(true);
  const [sunSettings, setSunSettings] = useState<ArchSunSettings>(() =>
    readStoredSunSettings()
  );
  const [archCamera, setArchCamera] = useState<ArchCameraPreset>('corner-3d');

  // Menus, Tools & Edit HUD state
  const [openMenu, setOpenMenu] = useState<'view' | 'look' | 'tools' | 'download' | null>(null);
  const [sunDockOpen, setSunDockOpen] = useState(false);
  const [moveMode, setMoveMode] = useState(false);
  const [tapeMode, setTapeMode] = useState(false);
  const [tapeLabel, setTapeLabel] = useState('');
  const [editHud, setEditHud] = useState<EditHudState | null>(null);
  const [editDimText, setEditDimText] = useState('');
  const [selectedSuGroup, setSelectedSuGroup] = useState<string | null>(null);

  // Vendor photo textures panel (IndexedDB, per-project)
  const [vendorPanelOpen, setVendorPanelOpen] = useState(false);
  const [vendorSlot, setVendorSlot] = useState('stone');
  const [vendorTileFt, setVendorTileFt] = useState(4);
  const [vendorRotation, setVendorRotation] = useState(0);
  const [vendorRoughness, setVendorRoughness] = useState(0.7);
  const [vendorStatus, setVendorStatus] = useState('');
  const [vendorVersion, setVendorVersion] = useState(0);

  // Export & Path-Tracing state
  const [rendering4k, setRendering4k] = useState(false);
  const [exportingGlb, setExportingGlb] = useState(false);
  const [exportingSkp, setExportingSkp] = useState(false);
  const [previewRenderSession, setPreviewRenderSession] =
    useState<RenderModeHandoffSession | null>(null);
  const [sheetPathSession, setSheetPathSession] =
    useState<RenderModeHandoffSession | null>(null);

  const handledGlbRequestRef = useRef(0);
  const handledSkpRequestRef = useRef(0);

  const effectiveAoEnabled = aoEnabled ?? aoOn;
  const effectiveAoMode = aoModeProp ?? aoMode;
  const effectiveHdriEnabled = hdriEnabledProp ?? hdriOn;
  const sketchUpLook = look === 'sketchup';
  const studioMode: ThreeStudioMode =
    look === 'clay'
      ? 'sketchup-clay'
      : look === 'hand-rendered'
        ? 'hand-rendered-3d'
        : 'standard';
  const exactModeActive =
    !sheetRenderMode &&
    look !== 'sketchup' &&
    studioMode === 'standard' &&
    (look === 'exact' || preset === 'ortho' || forceExactColour);
  const aoEffective =
    effectiveAoEnabled &&
    sheetRenderMode !== 'pathtraced' &&
    !exactModeActive &&
    !sketchUpLook &&
    studioMode !== 'hand-rendered-3d';

  // Sync shared Real-Sun settings from 2D studio toolbar
  useEffect(() => {
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<ArchSunSettings>).detail;
      if (detail) setSunSettings(detail);
    };
    window.addEventListener(ARCH_SUN_SYNC_EVENT, onSync);
    return () => window.removeEventListener(ARCH_SUN_SYNC_EVENT, onSync);
  }, []);

  // Mount ArchStudioEngine + ArchInteractionController once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const engine = new ArchStudioEngine(el, {
      initialPreset,
      onHudChange: (nextHud) => setHud(nextHud),
    });
    const controller = new ArchInteractionController(engine);
    engineRef.current = engine;
    interactionRef.current = controller;

    const ro = new ResizeObserver(() => engine.resize());
    ro.observe(el);

    return () => {
      ro.disconnect();
      controller.dispose();
      engine.dispose();
      interactionRef.current = null;
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep interaction callbacks fresh without remounting the WebGL engine
  useEffect(() => {
    interactionRef.current?.setCallbacks({
      onSelectElement,
      onMoveElement,
      onUpdateElement,
      onBeginHistoryBatch,
      onLibraryGhost,
      onPlaceElement,
      onCancelArm,
      onEditHudChange: (nextHud) => {
        setEditHud(nextHud);
        if (nextHud) setEditDimText(String(nextHud.inches));
      },
      onTapeLabelChange: setTapeLabel,
      onSketchUpGroupSelect: setSelectedSuGroup,
      onAnyPointerDown: () => setOpenMenu(null),
    });
  }, [
    onSelectElement,
    onMoveElement,
    onUpdateElement,
    onBeginHistoryBatch,
    onLibraryGhost,
    onPlaceElement,
    onCancelArm,
  ]);

  // Sync interaction controller state
  useEffect(() => {
    interactionRef.current?.syncState({
      embedded,
      selectedId,
      armedKind,
      moveMode,
      tapeMode,
      sketchUpLook,
    });
  }, [embedded, selectedId, armedKind, moveMode, tapeMode, sketchUpLook]);

  // Forward 2D library drag to 3D ghost preview
  useEffect(() => {
    interactionRef.current?.updateLibraryDrag(libraryDrag);
  }, [libraryDrag]);

  // Load & sync IndexedDB vendor photo textures (travels inside saved project JSON)
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      vendorDbAll()
        .then(async (rows) => {
          if (cancelled) return;
          for (const slot of VENDOR_SLOTS) clearVendorSlotTextures(slot.id);
          for (const rec of rows) {
            try {
              applyVendorRecord(rec, await vendorTextureFromDataUrl(rec));
            } catch {
              // skip corrupt record
            }
          }
          if (!cancelled) {
            setVendorStatus(
              rows.length
                ? `${rows.length} vendor texture${rows.length === 1 ? '' : 's'} loaded (saved with this project)`
                : 'No vendor textures in this project'
            );
            setVendorVersion((v) => v + 1);
          }
        })
        .catch(() => {
          // IndexedDB unavailable: procedural PBR textures remain active
        });
    };
    load();
    window.addEventListener(VENDOR_TEXTURES_CHANGED_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(VENDOR_TEXTURES_CHANGED_EVENT, load);
    };
  }, []);

  // Push live 4-side design data to ArchStudioEngine
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setSceneData({
      model,
      elements,
      activeSide,
      cornerSide,
      sideWidthsFeet,
      floorColors,
      floorFinishes,
      floorMaterials,
      parapetStyle,
      parapetColors,
      sheetRenderMode,
      sheetCamera,
      vendorVersion,
    });
    const raf = requestAnimationFrame(() => {
      interactionRef.current?.refreshSelectionOverlay();
    });
    return () => cancelAnimationFrame(raf);
  }, [
    model,
    elements,
    activeSide,
    cornerSide,
    sideWidthsFeet,
    floorColors,
    floorFinishes,
    floorMaterials,
    parapetStyle,
    parapetColors,
    sheetRenderMode,
    sheetCamera,
    vendorVersion,
  ]);

  // Push look, lighting, AO, HDRI & Bloom settings to ArchStudioEngine
  useEffect(() => {
    engineRef.current?.updateLookState({
      look:
        sheetRenderMode === 'clay'
          ? 'clay'
          : sheetRenderMode === 'photoreal' || sheetRenderMode === 'pathtraced'
            ? 'photoreal'
            : look,
      suStyle,
      timeOfDay,
      sunAzimuthDeg,
      syncRealSun,
      sunSettings,
      aoEnabled: effectiveAoEnabled,
      aoMode: effectiveAoMode,
      hdriEnabled: effectiveHdriEnabled,
      bloomEnabled,
      twoPointPerspective: true,
      forceExactColour,
    });
  }, [
    sheetRenderMode,
    look,
    suStyle,
    timeOfDay,
    sunAzimuthDeg,
    syncRealSun,
    sunSettings,
    effectiveAoEnabled,
    effectiveAoMode,
    effectiveHdriEnabled,
    bloomEnabled,
    forceExactColour,
  ]);

  // Keep Ortho Render Sheet camera reframed when mode/camera/side switches
  useEffect(() => {
    if (!sheetRenderMode) return;
    const nextPreset: ViewportCameraPreset =
      sheetCamera === 'hero' ? 'corner' : 'ortho';
    setPreset(nextPreset);
    const t = window.setTimeout(() => {
      engineRef.current?.setCameraPreset(nextPreset, true);
    }, 30);
    return () => window.clearTimeout(t);
  }, [sheetRenderMode, sheetCamera, activeSide]);

  // Ortho Render Sheet Path-Traced variant handoff
  useEffect(() => {
    if (sheetRenderMode !== 'pathtraced') {
      setSheetPathSession((prev) => {
        if (prev && engineRef.current) {
          endRenderModeHandoff(engineRef.current, prev);
        }
        return null;
      });
      return;
    }
    let session: RenderModeHandoffSession | null = null;
    const timer = window.setTimeout(() => {
      const engine = engineRef.current;
      if (!engine) return;
      session = beginRenderModeHandoff(engine, { variant: 'sheet' });
      setSheetPathSession(session);
    }, 600);
    return () => {
      window.clearTimeout(timer);
      if (session && engineRef.current) {
        endRenderModeHandoff(engineRef.current, session);
      }
      setSheetPathSession(null);
    };
  }, [sheetRenderMode, sheetCamera, activeSide]);

  // Keyboard Escape handling (cancels arming / tape / move mode before closing)
  useEffect(() => {
    if (embedded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (interactionRef.current?.handleEscape()) {
        if (tapeMode) {
          setTapeMode(false);
          setTapeLabel('');
        }
        return;
      }
      if (moveMode) {
        setMoveMode(false);
        return;
      }
      if (openMenu) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [embedded, tapeMode, moveMode, openMenu]);

  // Camera preset helper
  const handleSelectCamera = useCallback((next: ViewportCameraPreset) => {
    setPreset(next);
    engineRef.current?.setCameraPreset(next, false);
  }, []);

  // Export handlers (GLB, SKP, 4K PNG, Path-Traced RenderMode)
  const slugBase = (
    projectName ||
    glbFileName?.replace(/\.glb$/i, '') ||
    sheetFileBase ||
    `facade-${model.buildingCode.toLowerCase()}`
  )
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'facade';

  const handleDownload4K = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine || rendering4k) return;
    setRendering4k(true);
    try {
      await exportEngineHighResPng(engine, `${slugBase}-3d-4k.png`, 3840, 2160);
    } finally {
      setRendering4k(false);
    }
  }, [rendering4k, slugBase]);

  const handleDownloadGlb = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine || exportingGlb) return;
    setExportingGlb(true);
    try {
      await exportEngineToGlb(engine, glbFileName || `${slugBase}-facade.glb`);
    } catch {
      // status written to window.__glbStatus; design remains untouched
    } finally {
      setExportingGlb(false);
    }
  }, [exportingGlb, glbFileName, slugBase]);

  const handleDownloadSkp = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine || exportingSkp) return;
    setExportingSkp(true);
    try {
      await exportEngineToSkp(engine, skpFileName || `${slugBase}-facade.skp`);
    } catch {
      // status written to window.__skpStatus; design remains untouched
    } finally {
      setExportingSkp(false);
    }
  }, [exportingSkp, skpFileName, slugBase]);

  // App Export-menu GLB trigger
  useEffect(() => {
    if (!glbExportRequest || glbExportRequest === handledGlbRequestRef.current) return;
    handledGlbRequestRef.current = glbExportRequest;
    const t = window.setTimeout(() => {
      void handleDownloadGlb().finally(() => onGlbExported?.());
    }, 500);
    return () => window.clearTimeout(t);
  }, [glbExportRequest, handleDownloadGlb, onGlbExported]);

  // App Export-menu SketchUp .skp trigger
  useEffect(() => {
    if (!skpExportRequest || skpExportRequest === handledSkpRequestRef.current) return;
    handledSkpRequestRef.current = skpExportRequest;
    const t = window.setTimeout(() => {
      void handleDownloadSkp().finally(() => onSkpExported?.());
    }, 500);
    return () => window.clearTimeout(t);
  }, [skpExportRequest, handleDownloadSkp, onSkpExported]);

  const handleOpenPreviewRenderMode = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const session = beginRenderModeHandoff(engine, { variant: 'preview' });
    setPreviewRenderSession(session);
  }, []);

  const handleClosePreviewRenderMode = useCallback(() => {
    if (engineRef.current && previewRenderSession) {
      endRenderModeHandoff(engineRef.current, previewRenderSession);
    }
    setPreviewRenderSession(null);
  }, [previewRenderSession]);

  const handlePreviewRasterFallback = useCallback(() => {
    handleClosePreviewRenderMode();
    window.setTimeout(() => void handleDownload4K(), 100);
  }, [handleClosePreviewRenderMode, handleDownload4K]);

  // Vendor photo texture panel actions
  const handleVendorFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = async () => {
        const rec: VendorTextureRecord = {
          slot: vendorSlot,
          dataUrl: String(reader.result),
          tileFt: vendorTileFt,
          rotationDeg: vendorRotation,
          roughness: vendorRoughness,
          name: file.name,
        };
        try {
          applyVendorRecord(rec, await vendorTextureFromDataUrl(rec));
          await vendorDbPut(rec);
          setVendorStatus(
            `${VENDOR_SLOTS.find((v) => v.id === vendorSlot)?.label}: ${file.name} applied (saved with this project)`
          );
          setVendorVersion((v) => v + 1);
        } catch {
          setVendorStatus('Could not read that image — try a JPG or PNG photo.');
        }
      };
      reader.readAsDataURL(file);
    },
    [vendorSlot, vendorTileFt, vendorRotation, vendorRoughness]
  );

  const handleApplyVendorSettings = useCallback(async () => {
    const ok = updateVendorSlotMeta(vendorSlot, {
      tileFt: vendorTileFt,
      rotationDeg: vendorRotation,
      roughness: vendorRoughness,
    });
    if (!ok) {
      setVendorStatus('Upload a photo for this slot first.');
      return;
    }
    try {
      const rows = await vendorDbAll();
      const rec = rows.find((r) => r.slot === vendorSlot);
      if (rec) {
        await vendorDbPut({
          ...rec,
          tileFt: vendorTileFt,
          rotationDeg: vendorRotation,
          roughness: vendorRoughness,
        });
      }
    } catch {
      // session-only update
    }
    const label = VENDOR_SLOTS.find((v) => v.id === vendorSlot)?.label ?? vendorSlot;
    setVendorStatus(
      `${label}: tile ${vendorTileFt} ft, rotation ${vendorRotation}°, roughness ${vendorRoughness.toFixed(2)}`
    );
    setVendorVersion((v) => v + 1);
  }, [vendorSlot, vendorTileFt, vendorRotation, vendorRoughness]);

  const handleClearVendorSlot = useCallback(async () => {
    clearVendorSlotTextures(vendorSlot);
    try {
      await vendorDbDelete(vendorSlot);
    } catch {
      // session-only clear
    }
    const label = VENDOR_SLOTS.find((v) => v.id === vendorSlot)?.label ?? vendorSlot;
    setVendorStatus(`${label}: back to built-in material`);
    setVendorVersion((v) => v + 1);
  }, [vendorSlot]);

  const applyTypedDim = useCallback(() => {
    interactionRef.current?.applyTypedDimension(editDimText);
  }, [editDimText]);

  const lookLabel = sketchUpLook
    ? 'SketchUp'
    : look === 'clay'
      ? 'Clay'
      : look === 'hand-rendered'
        ? 'Hand 3D'
        : exactModeActive
          ? 'Exact Colour'
          : 'Photoreal';

  return (
    <div
      ref={containerRef}
      className={
        embedded
          ? 'relative w-full h-full bg-[#EDF0F3] overflow-hidden touch-none overscroll-none'
          : 'absolute inset-0 z-30 bg-[#EDF0F3] overflow-hidden touch-none overscroll-none'
      }
      onPointerDownCapture={(e) =>
        interactionRef.current?.handlePointerDown(e.clientX, e.clientY, e.button)
      }
      onPointerMove={(e) =>
        interactionRef.current?.handlePointerMove(e.clientX, e.clientY)
      }
      onPointerUp={(e) =>
        interactionRef.current?.handlePointerUp(e.clientX, e.clientY, e.pointerType)
      }
      onPointerCancel={() => interactionRef.current?.handlePointerCancel()}
      data-testid="three-d-preview"
      data-sheet-render={sheetRenderMode ?? ''}
      data-sheet-camera={sheetRenderMode ? sheetCamera : ''}
      data-ao-enabled={effectiveAoEnabled ? 'on' : 'off'}
      data-ao-effective={aoEffective ? 'on' : 'off'}
      data-ao-mode={effectiveAoMode}
      data-hdri={effectiveHdriEnabled ? 'on' : 'off'}
      role="region"
      aria-label="3D preview"
    >
      {/* Full Studio Chrome (hidden when embedded in Detailing Sheet / Ortho Render Sheet) */}
      {!embedded && (
        <>
          {/* Bottom-Left Status HUD */}
          <div
            title="Drag to orbit · Scroll to zoom · Drag library items onto any wall"
            className={`absolute bottom-3 left-3 max-w-[46%] sm:max-w-[310px] rounded-lg bg-white/90 backdrop-blur border border-slate-200 shadow-sm px-2.5 py-1.5 pointer-events-none ${
              tapeMode || editHud || sunDockOpen ? 'max-sm:hidden' : ''
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <Box className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
              <span>ArchStudio 3D</span>
              <span className="ml-auto text-[10px] font-mono text-slate-500">
                {lookLabel}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {preset === 'ortho'
                ? `${SIDE_LABEL[activeSide]} Ortho · Exact 1:1 · Right-drag pan`
                : 'Drag orbit · Scroll zoom'}{' '}
              ·{' '}
              <span className="font-mono tabular-nums text-slate-700">
                Az {Math.round(hud.az)}° · El {Math.round(hud.el)}° ·{' '}
                {hud.zoom.toFixed(1)}×{hud.fps > 0 ? ` · ${hud.fps} fps` : ''}
              </span>
            </p>
            <p className="text-[11px] text-slate-500">
              {model.buildingCode} ·{' '}
              <span className="font-mono tabular-nums">
                Front {formatFeetToFeetInches(model.plotWidthFeet)} ×{' '}
                {SIDE_LABEL[cornerSide]}{' '}
                {formatFeetToFeetInches(
                  sideWidthsFeet?.[cornerSide] ??
                    buildingDepthFt(model.plotWidthFeet, sideWidthsFeet, cornerSide)
                )}{' '}
                × {formatInches(model.totalHeightInches)} H
              </span>{' '}
              · {elements.length} {elements.length === 1 ? 'element' : 'elements'}
            </p>
            {sketchUpLook && (
              <p className="text-[11px] font-medium text-[#1D4ED8]">
                SketchUp Look · click element to select group
                {selectedSuGroup ? ` · ${selectedSuGroup}` : ''}
              </p>
            )}
            {armedKind && (
              <p className="text-[11px] font-semibold text-[#1D4ED8]">
                Placing: {getElementDefinition(armedKind).name} — click wall, Esc to cancel
              </p>
            )}
            {selectedId && !armedKind && (
              <p className="text-[11px] font-medium text-slate-700">
                Selected:{' '}
                {(() => {
                  const el = elements.find((o) => o.id === selectedId);
                  return el ? getElementDefinition(el.kind).name : '';
                })()}{' '}
                · green move, blue resize, pink depth, cyan recess
              </p>
            )}
          </div>

          {/* Top-Right Studio Toolbar: View / Look / Sun / Tools / Download / Back */}
          <div
            className="absolute top-3 right-3 z-40 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center justify-end gap-1.5"
            onPointerDown={(e) => e.stopPropagation()}
            data-testid="three-d-toolbar"
          >
            <button
              type="button"
              onClick={() => {
                setSunDockOpen((v) => !v);
                setOpenMenu(null);
              }}
              aria-pressed={sunDockOpen}
              title="Time-of-day sky, sun azimuth & dusk LED bloom"
              className={`h-9 px-2.5 sm:px-3 rounded-lg border shadow-sm inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold transition-colors ${
                sunDockOpen
                  ? 'bg-amber-500 border-amber-500 text-white'
                  : 'bg-white/95 border-slate-200 text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{syncRealSun && sunSettings.realSunEnabled ? 'Real Sun' : formatHour(timeOfDay)}</span>
            </button>

            {(
              [
                {
                  id: 'view' as const,
                  label: `View · ${CAMERA_MENU_ITEMS.find((c) => c.id === preset)?.label ?? 'Corner'}`,
                  icon: Camera,
                },
                { id: 'look' as const, label: `Look · ${lookLabel}`, icon: Palette },
                {
                  id: 'tools' as const,
                  label: `Tools${moveMode || tapeMode || vendorPanelOpen ? ' ●' : ''}`,
                  icon: Wrench,
                },
                { id: 'download' as const, label: 'Download', icon: Download },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <div key={id} className="relative">
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={openMenu === id}
                  aria-label={`${label} menu`}
                  onClick={() => setOpenMenu(openMenu === id ? null : id)}
                  className={`h-9 px-2.5 sm:px-3 rounded-lg border shadow-sm inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                    openMenu === id
                      ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                      : 'bg-white/95 border-slate-200 text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{label}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${openMenu === id ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>

                {openMenu === id && (
                  <div
                    role="menu"
                    aria-label={`${id} options`}
                    className="absolute right-0 top-11 w-64 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
                  >
                    <p className="border-b border-slate-100 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {id === 'view'
                        ? 'Camera view'
                        : id === 'look'
                          ? 'Look / lighting'
                          : id === 'tools'
                            ? '3D Edit & tools'
                            : 'Download / export'}
                    </p>
                    <div className="p-1.5">
                      {id === 'view' && (
                        <>
                          {CAMERA_MENU_ITEMS.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              role="menuitemradio"
                              aria-checked={preset === c.id}
                              aria-label={`${c.label} camera view`}
                              onClick={() => {
                                handleSelectCamera(c.id);
                                setOpenMenu(null);
                              }}
                              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium ${
                                preset === c.id
                                  ? 'bg-blue-50 text-[#1D4ED8]'
                                  : 'text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <span>
                                {c.label} — {c.desc}
                              </span>
                              {preset === c.id && <Check className="w-4 h-4" aria-hidden="true" />}
                            </button>
                          ))}
                          <p className="px-3 py-2 text-[11px] leading-snug text-slate-500">
                            Switch Front / Left / Right / Rear tabs in the header to frame any side.
                          </p>
                        </>
                      )}

                      {id === 'look' && (
                        <>
                          <button
                            type="button"
                            role="menuitemradio"
                            aria-checked={!exactModeActive && look === 'photoreal'}
                            onClick={() => {
                              setForceExactColour(false);
                              setLook('photoreal');
                              setOpenMenu(null);
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium ${
                              !exactModeActive && look === 'photoreal'
                                ? 'bg-blue-50 text-[#1D4ED8]'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span>Photoreal PBR + Preetham Sky</span>
                            {!exactModeActive && look === 'photoreal' && <Check className="w-4 h-4" />}
                          </button>

                          <button
                            type="button"
                            role="menuitemcheckbox"
                            aria-checked={exactModeActive}
                            aria-label="Toggle Exact Colour mode"
                            onClick={() => {
                              setForceExactColour((v) => !v);
                              setLook('photoreal');
                              setOpenMenu(null);
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium ${
                              exactModeActive
                                ? 'bg-blue-50 text-[#1D4ED8]'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span>Exact Colour (2D hex 1:1)</span>
                            {exactModeActive && <Check className="w-4 h-4" />}
                          </button>

                          <button
                            type="button"
                            role="menuitemcheckbox"
                            aria-checked={sketchUpLook}
                            aria-label="Toggle SketchUp Look"
                            onClick={() =>
                              setLook((prev) => (prev === 'sketchup' ? 'photoreal' : 'sketchup'))
                            }
                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium ${
                              sketchUpLook
                                ? 'bg-blue-50 text-[#1D4ED8]'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span>SketchUp Look</span>
                            {sketchUpLook && <Check className="w-4 h-4" />}
                          </button>

                          {sketchUpLook && (
                            <label className="block px-3 py-1.5 text-[11px] font-medium text-slate-600">
                              SketchUp style
                              <select
                                aria-label="SketchUp style"
                                value={suStyle}
                                onChange={(e) => setSuStyle(e.target.value as SketchUpStyleMode)}
                                className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700"
                              >
                                <option value="textures">Shaded with Textures</option>
                                <option value="shaded">Shaded</option>
                                <option value="hidden">Hidden Line</option>
                                <option value="mono">Monochrome</option>
                              </select>
                            </label>
                          )}

                          <div className="my-1 border-t border-slate-100" />

                          <button
                            type="button"
                            role="menuitemcheckbox"
                            aria-checked={effectiveAoEnabled}
                            aria-label="Toggle AO depth (ambient occlusion)"
                            onClick={() => setAoOn((v) => !v)}
                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium ${
                              effectiveAoEnabled
                                ? 'bg-blue-50 text-[#1D4ED8]'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span>
                              AO depth
                              {exactModeActive || sketchUpLook || studioMode === 'hand-rendered-3d'
                                ? ' (paused)'
                                : ''}
                            </span>
                            {effectiveAoEnabled && <Check className="w-4 h-4" />}
                          </button>

                          <div className="flex items-center gap-1.5 px-1.5 py-1" role="group" aria-label="AO engine">
                            {(['n8ao', 'gtao'] as const).map((engineId) => (
                              <button
                                key={engineId}
                                type="button"
                                role="menuitemradio"
                                aria-checked={effectiveAoMode === engineId}
                                aria-label={`AO engine ${engineId.toUpperCase()}`}
                                onClick={() => {
                                  setAoMode(engineId);
                                  storeAoMode(engineId);
                                }}
                                className={`h-7 flex-1 rounded-lg border text-[11px] font-semibold uppercase ${
                                  effectiveAoMode === engineId
                                    ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                {engineId}
                              </button>
                            ))}
                          </div>

                          <button
                            type="button"
                            role="menuitemcheckbox"
                            aria-checked={effectiveHdriEnabled}
                            aria-label="Toggle HDRI sky reflections"
                            onClick={() =>
                              setHdriOn((v) => {
                                storeHdriEnabled(!v);
                                return !v;
                              })
                            }
                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium ${
                              effectiveHdriEnabled
                                ? 'bg-blue-50 text-[#1D4ED8]'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span>HDRI / Sky Reflections</span>
                            {effectiveHdriEnabled && <Check className="w-4 h-4" />}
                          </button>

                          <button
                            type="button"
                            role="menuitemcheckbox"
                            aria-checked={bloomEnabled}
                            aria-label="Toggle warm LED bloom"
                            onClick={() => setBloomEnabled((v) => !v)}
                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium ${
                              bloomEnabled
                                ? 'bg-amber-50 text-amber-700'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span>Dusk LED Bloom (Desktop)</span>
                            {bloomEnabled && <Check className="w-4 h-4" />}
                          </button>
                        </>
                      )}

                      {id === 'tools' && (
                        <>
                          <button
                            type="button"
                            role="menuitemcheckbox"
                            aria-checked={moveMode}
                            aria-label="Toggle move elements in 3D"
                            onClick={() => {
                              setMoveMode((v) => !v);
                              setOpenMenu(null);
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium ${
                              moveMode
                                ? 'bg-blue-50 text-[#1D4ED8]'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span>Move in 3D (wall plane)</span>
                            {moveMode && <Check className="w-4 h-4" />}
                          </button>

                          <button
                            type="button"
                            role="menuitemcheckbox"
                            aria-checked={tapeMode}
                            aria-label="Toggle tape measure in 3D"
                            onClick={() => {
                              setTapeMode((v) => {
                                const next = !v;
                                if (!next) interactionRef.current?.clearTape();
                                return next;
                              });
                              setOpenMenu(null);
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium ${
                              tapeMode
                                ? 'bg-pink-50 text-[#C2188B]'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span>3D Tape Measure</span>
                            {tapeMode && <Check className="w-4 h-4" />}
                          </button>

                          <button
                            type="button"
                            role="menuitemcheckbox"
                            aria-checked={vendorPanelOpen}
                            aria-label="Upload your own vendor photo texture"
                            onClick={() => {
                              setVendorPanelOpen((v) => !v);
                              setOpenMenu(null);
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium ${
                              vendorPanelOpen
                                ? 'bg-blue-50 text-[#1D4ED8]'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2">
                              <Upload className="w-3.5 h-3.5" />
                              Vendor Photo Texture
                            </span>
                            {vendorPanelOpen && <Check className="w-4 h-4" />}
                          </button>

                          <div className="my-1 border-t border-slate-100" />
                          <div className="flex items-center gap-1.5 px-1.5 py-1">
                            {([-1, 1] as const).map((dir) => (
                              <button
                                key={dir}
                                type="button"
                                data-zoom-3d={dir}
                                aria-label={dir > 0 ? 'Zoom in 3D view' : 'Zoom out 3D view'}
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  engineRef.current?.zoomStep(dir);
                                }}
                                className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                {dir > 0 ? (
                                  <ZoomIn className="w-4 h-4" />
                                ) : (
                                  <ZoomOut className="w-4 h-4" />
                                )}
                                {dir > 0 ? 'Zoom in' : 'Zoom out'}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            aria-label="Reset 3D view"
                            onClick={() => {
                              handleSelectCamera('corner');
                              setOpenMenu(null);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Reset view
                          </button>
                        </>
                      )}

                      {id === 'download' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              void handleDownload4K();
                              setOpenMenu(null);
                            }}
                            disabled={rendering4k}
                            aria-label="Download 4K render"
                            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                          >
                            <span>{rendering4k ? 'Rendering 4K…' : '4K PNG Image'}</span>
                            <Download className="w-3.5 h-3.5 text-slate-400" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void handleDownloadGlb();
                              setOpenMenu(null);
                            }}
                            disabled={exportingGlb}
                            aria-label="Download GLB for Twinmotion"
                            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                          >
                            <span>{exportingGlb ? 'Exporting GLB…' : 'GLB for Twinmotion'}</span>
                            <Download className="w-3.5 h-3.5 text-slate-400" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void handleDownloadSkp();
                              setOpenMenu(null);
                            }}
                            disabled={exportingSkp}
                            aria-label="Download for SketchUp Free (.skp)"
                            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                          >
                            <span>{exportingSkp ? 'Exporting SKP…' : 'SketchUp Free (.skp)'}</span>
                            <Download className="w-3.5 h-3.5 text-slate-400" />
                          </button>
                          <div className="my-1 border-t border-slate-100" />
                          <button
                            type="button"
                            onClick={() => {
                              handleOpenPreviewRenderMode();
                              setOpenMenu(null);
                            }}
                            aria-label="Open path-traced render mode"
                            className="flex w-full items-center justify-between rounded-lg bg-[#1D4ED8] px-3 py-2 text-left text-xs font-semibold text-white hover:bg-[#1E40AF]"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Sparkles className="w-3.5 h-3.5" />
                              Render
                            </span>
                            <span className="text-[10px] font-medium text-blue-100">
                              path-traced
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}

            <button
              type="button"
              onClick={onClose}
              aria-label="Back to 2D editor"
              className="h-9 px-3 rounded-lg bg-[#1D4ED8] text-[11px] sm:text-xs font-semibold text-white shadow-sm hover:bg-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
            >
              Back to 2D
            </button>
          </div>

          {/* SketchUp Clay / Hand-Rendered Studio Mode Switcher */}
          <ArchThreeStudioToolbar
            studioMode={studioMode}
            activeCamera={archCamera}
            onChangeStudioMode={(nextMode) => {
              if (nextMode === 'standard') {
                setLook('photoreal');
              } else if (nextMode === 'sketchup-clay') {
                setForceExactColour(false);
                setLook('clay');
              } else {
                setForceExactColour(false);
                setLook('hand-rendered');
              }
              const pairedCam: ArchCameraPreset =
                nextMode === 'sketchup-clay'
                  ? 'clay-ortho-front'
                  : nextMode === 'hand-rendered-3d'
                    ? 'hand-1pt-front'
                    : 'corner-3d';
              setArchCamera(pairedCam);
              engineRef.current?.applyStudioCameraPreset(pairedCam);
            }}
            onSelectCamera={(camPreset) => {
              setArchCamera(camPreset);
              engineRef.current?.applyStudioCameraPreset(camPreset);
            }}
            onExportStudioPng={() => {
              if (!engineRef.current) return;
              exportEngineStudioPng(engineRef.current, studioMode, slugBase);
            }}
          />

          {/* Floating Sun & Time-of-Day Scrubber Dock */}
          {sunDockOpen && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-14 left-1/2 z-40 -translate-x-1/2 w-[min(94%,650px)] rounded-2xl bg-slate-900/90 backdrop-blur-md border border-white/10 px-4 py-2.5 shadow-2xl flex flex-wrap items-center gap-3 text-slate-200"
            >
              <button
                type="button"
                onClick={() => setSyncRealSun((v) => !v)}
                className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                  syncRealSun
                    ? 'bg-[#1D4ED8] text-white'
                    : 'bg-white/10 text-slate-300 hover:bg-white/20'
                }`}
              >
                Real Sun {syncRealSun ? 'On' : 'Manual'}
              </button>

              <div className="inline-flex items-center gap-1">
                {TIME_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setSyncRealSun(false);
                      setTimeOfDay(p.hour);
                    }}
                    className={`h-7 px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                      !syncRealSun && Math.abs(timeOfDay - p.hour) < 0.75
                        ? 'bg-amber-400 text-slate-950 font-semibold'
                        : 'bg-white/5 text-slate-300 hover:bg-white/15'
                    }`}
                  >
                    <p.icon className="w-3 h-3" />
                    <span>{p.label}</span>
                  </button>
                ))}
              </div>

              <label className="flex-1 min-w-[130px] flex items-center gap-2 text-[11px]">
                <span className="font-mono text-amber-300 w-16 shrink-0">
                  {formatHour(timeOfDay)}
                </span>
                <input
                  type="range"
                  min={6.2}
                  max={20.2}
                  step={0.1}
                  value={timeOfDay}
                  onChange={(e) => {
                    setSyncRealSun(false);
                    setTimeOfDay(Number(e.target.value));
                  }}
                  className="w-full accent-amber-400"
                  aria-label="Time of day"
                />
              </label>

              <label className="w-24 flex items-center gap-1.5 text-[11px]">
                <span className="text-slate-400 text-[10px]">Az</span>
                <input
                  type="range"
                  min={-140}
                  max={140}
                  step={2}
                  value={sunAzimuthDeg}
                  onChange={(e) => {
                    setSyncRealSun(false);
                    setSunAzimuthDeg(Number(e.target.value));
                  }}
                  className="w-full accent-amber-400"
                  aria-label="Sun azimuth"
                />
              </label>
            </div>
          )}

          {/* 3D Edit HUD + Exact Dimension Input + Tape Measure Readout */}
          {(editHud || tapeLabel || tapeMode) && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-3 left-1/2 z-40 -translate-x-1/2 rounded-lg bg-white/95 border border-slate-200 shadow-lg px-3 py-2 flex items-center gap-2 max-w-[94%]"
            >
              {tapeMode ? (
                <span className="text-[11px] font-medium text-slate-700">
                  {tapeLabel || 'Tape: click the first point'}
                </span>
              ) : editHud ? (
                <>
                  <span className="text-[11px] font-semibold text-slate-800 whitespace-nowrap">
                    {editHud.label}: {formatInches(editHud.inches)}
                  </span>
                  {editHud.kind !== 'move' && (
                    <>
                      <input
                        aria-label="Type exact dimension in inches or feet-inches"
                        value={editDimText}
                        onChange={(e) => setEditDimText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') applyTypedDim();
                          e.stopPropagation();
                        }}
                        className="w-20 h-7 rounded border border-slate-300 px-1.5 text-[11px] font-mono"
                      />
                      <button
                        type="button"
                        onClick={applyTypedDim}
                        className="h-7 px-2 rounded bg-[#1D4ED8] text-[11px] font-medium text-white hover:bg-[#1E40AF]"
                      >
                        Set exact
                      </button>
                      <span className="hidden sm:inline text-[10px] text-slate-500">
                        in or ft-in
                      </span>
                    </>
                  )}
                </>
              ) : null}
            </div>
          )}

          {/* Vendor Photo Texture Panel (Local IndexedDB, travels inside saved .json) */}
          {vendorPanelOpen && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute left-3 top-28 z-40 w-72 rounded-xl bg-white/95 border border-slate-200 shadow-xl p-3 text-slate-800"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold">Vendor Photo Texture</p>
                <button
                  type="button"
                  aria-label="Close vendor texture panel"
                  onClick={() => setVendorPanelOpen(false)}
                  className="w-6 h-6 inline-flex items-center justify-center rounded hover:bg-slate-100"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Upload a vendor material photo for any slot. Applies live in 3D and GLB export, and saves inside your project file.
              </p>
              <label className="mt-2 block text-[11px] font-medium text-slate-600">
                Material slot
              </label>
              <select
                value={vendorSlot}
                onChange={(e) => setVendorSlot(e.target.value)}
                className="mt-0.5 w-full h-8 rounded border border-slate-300 bg-white px-2 text-xs"
              >
                {VENDOR_SLOTS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
              <label className="mt-2 block text-[11px] font-medium text-slate-600">
                Photo tile size: {vendorTileFt} ft
              </label>
              <input
                type="range"
                min={1}
                max={12}
                step={0.5}
                value={vendorTileFt}
                onChange={(e) => setVendorTileFt(Number(e.target.value))}
                className="w-full"
              />
              <label className="mt-1 block text-[11px] font-medium text-slate-600">
                Rotation
              </label>
              <select
                value={vendorRotation}
                onChange={(e) => setVendorRotation(Number(e.target.value))}
                className="mt-0.5 w-full h-8 rounded border border-slate-300 bg-white px-2 text-xs"
              >
                {[0, 90, 180, 270].map((d) => (
                  <option key={d} value={d}>
                    {d}°
                  </option>
                ))}
              </select>
              <label className="mt-2 block text-[11px] font-medium text-slate-600">
                Roughness: {vendorRoughness.toFixed(2)}
              </label>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={vendorRoughness}
                onChange={(e) => setVendorRoughness(Number(e.target.value))}
                className="w-full"
              />
              <label className="mt-2 flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-[#1D4ED8] text-xs font-medium text-white hover:bg-[#1E40AF]">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Upload vendor photo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleVendorFile(f);
                    e.target.value = '';
                  }}
                />
              </label>
              <div className="mt-2 flex gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleApplyVendorSettings()}
                  className="h-8 flex-1 rounded-md border border-slate-300 bg-white text-[11px] font-medium hover:bg-slate-50"
                >
                  Apply settings
                </button>
                <button
                  type="button"
                  onClick={() => void handleClearVendorSlot()}
                  className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-[11px] font-medium hover:bg-slate-50"
                >
                  Clear
                </button>
              </div>
              {vendorStatus && <p className="mt-2 text-[11px] text-slate-600">{vendorStatus}</p>}
            </div>
          )}
        </>
      )}

      {/* Ortho Render Sheet Path-Traced Overlay */}
      {sheetRenderMode === 'pathtraced' && !sheetPathSession && (
        <div
          className="absolute left-1/2 top-3 z-40 -translate-x-1/2 rounded-md bg-slate-900/85 px-3 py-1.5 text-xs font-medium text-white"
          role="status"
          data-testid="sheet-pathtracer-preparing"
        >
          Preparing Path Traced…
        </div>
      )}
      {sheetRenderMode === 'pathtraced' && sheetPathSession && (
        <React.Suspense
          fallback={
            <div
              className="absolute inset-0 z-40 flex items-center justify-center bg-slate-900 text-sm text-white"
              role="status"
            >
              Loading path tracer…
            </div>
          }
        >
          <RenderMode
            key={`sheet-${activeSide}-${sheetCamera}`}
            variant="sheet"
            sheetCamera={sheetCamera}
            sheetSideLabel={SIDE_LABEL[activeSide]}
            content={sheetPathSession.content}
            model={sheetPathSession.model}
            liveCamera={sheetPathSession.liveCamera}
            liveOrthoCamera={sheetPathSession.liveOrthoCamera}
            liveTarget={sheetPathSession.liveTarget}
            extraObjects={sheetPathSession.extraObjects}
            skyColors={sheetPathSession.skyColors}
            sunPosition={sheetPathSession.sunPosition}
            fileBase={sheetFileBase || slugBase}
            onClose={onSheetRasterFallback ?? onClose}
            onRasterFallback={onSheetRasterFallback ?? onClose}
          />
        </React.Suspense>
      )}

      {/* Preview Path-Traced RenderMode Overlay */}
      {previewRenderSession && (
        <React.Suspense
          fallback={
            <div
              className="absolute inset-0 z-40 flex items-center justify-center bg-slate-900 text-sm text-white"
              role="status"
            >
              Loading render engine…
            </div>
          }
        >
          <RenderMode
            content={previewRenderSession.content}
            model={previewRenderSession.model}
            liveCamera={previewRenderSession.liveCamera}
            liveTarget={previewRenderSession.liveTarget}
            fileBase={slugBase}
            onClose={handleClosePreviewRenderMode}
            onRasterFallback={handlePreviewRasterFallback}
          />
        </React.Suspense>
      )}
    </div>
  );
}