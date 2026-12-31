import { ChevronDown, ChevronRight, Minus, Plus, Search, Star, X } from 'lucide-react';
import {
  ChangeEvent,
  KeyboardEvent,
  memo,
  PointerEvent as ReactPointerEvent,
  ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { DEFAULT_WALL_COLOR, MaterialSwatch } from '../lib/colors';
import {
  COMMON_PLOT_WIDTHS_FT,
  DEFAULT_LINTEL_INCHES,
  DEFAULT_SILL_INCHES,
  DEFAULT_WALL_FINISH,
  DatumSettings,
  ElevationModel,
  FLOOR_CLEAR_INCHES,
  FLOOR_TO_FLOOR_INCHES,
  MAX_LINTEL_INCHES,
  MAX_PLINTH_INCHES,
  MAX_PLOT_WIDTH_FT,
  MAX_SILL_INCHES,
  MAX_UPPER_FLOORS,
  MIN_LINTEL_INCHES,
  MIN_PLINTH_INCHES,
  MIN_PLOT_WIDTH_FT,
  MIN_SILL_INCHES,
  MIN_UPPER_FLOORS,
  PARAPET_INCHES,
  PARAPET_STYLES,
  PLINTH_INCHES,
  ParapetStyle,
  SLAB_INCHES,
  WALL_FINISHES,
  WallFinish,
  clampLintelInches,
  clampPlinthInches,
  clampSillInches,
  formatFeetToFeetInches,
  formatInches,
  getDefaultDatumSettings,
  BuildingGeometryConfig,
} from '../lib/elevation';
import {
  ELEMENT_CATEGORIES,
  ELEMENT_LIBRARY,
  ELEMENT_LIBRARY_BY_CATEGORY,
  ElementCategoryId,
  ElementKind,
  FacadeElement,
} from '../lib/elements';
import { LAYERS, LayerId } from '../lib/layers';
import { PresetId, STARTER_PRESETS } from '../lib/presets';
import { ProjectInfo } from '../lib/projectInfo';
import { Snapshot, UserPreset } from '../lib/customSaves';
import { ColourControl } from './ColourControl';
import { MaterialLibraryPanel } from './MaterialLibraryPanel';
import { LIBRARY_MATERIALS, type FloorMaterialAssignment } from '../lib/materialLibrary';
import { ElementThumbnail } from './ElementDrawing';
import { ProjectInfoForm } from './ProjectInfoForm';
import { RayonTools } from './RayonTools';
import { BuildingGeometryPanel } from './BuildingGeometryPanel';
import { PARAPET_COMBOS, ParapetColors, isParapet7, parapetColorValue } from '../lib/parapetDesigns';

interface ControlPanelProps {
  plotWidthFeet: number;
  frontWidthFeet?: number;
  depthFeet?: number;
  /** Label of the side whose width is being edited (Front / Left Side / Right Side). */
  sideLabel?: string;
  onPlotWidthChange: (feet: number) => void;
  upperFloors: number;
  onUpperFloorsChange: (upperFloors: number) => void;
  buildingGeometry: BuildingGeometryConfig;
  onBuildingGeometryChange: (g: BuildingGeometryConfig) => void;
  parapetStyle: ParapetStyle;
  onParapetStyleChange: (style: ParapetStyle) => void;
  parapetColors?: ParapetColors;
  onParapetColorsChange: (colors: ParapetColors) => void;
  model: ElevationModel;
  floorColors: Record<number, string>;
  floorFinishes: Record<number, WallFinish>;
  floorMaterials?: Record<number, FloorMaterialAssignment>;
  onFloorLibraryMaterialChange: (
    floorIndex: number,
    assignment: FloorMaterialAssignment | null
  ) => void;
  activeFloorIndex: number;
  onSelectFloor: (floorIndex: number) => void;
  onFloorColorChange: (floorIndex: number, exactHex: string) => void;
  onFloorFinishChange: (floorIndex: number, finish: WallFinish) => void;
  onFloorMaterialChange: (
    floorIndex: number,
    exactHex: string,
    finish: WallFinish
  ) => void;
  onLibraryItemPointerDown: (
    kind: ElementKind,
    event: ReactPointerEvent<HTMLButtonElement>
  ) => void;
  /** Keyboard / assistive activation of a library card (Enter/Space click
   *  with detail 0). Pointer clicks are handled by the drag flow, so this
   *  never double-adds (C6). */
  onLibraryItemActivate?: (kind: ElementKind) => void;
  activeDragKind: ElementKind | null;
  onSelectPreset: (presetId: PresetId) => void;
  /** User-saved presets ("My presets") */
  userPresets: readonly UserPreset[];
  onSaveUserPreset: (name: string) => void;
  onApplyUserPreset: (id: string) => void;
  onDeleteUserPreset: (id: string) => void;
  /** Option snapshots */
  snapshots: readonly Snapshot[];
  onSaveSnapshot: (name: string) => void;
  onRestoreSnapshot: (id: string) => void;
  onDeleteSnapshot: (id: string) => void;
  datumSettings: DatumSettings;
  onDatumSettingsChange: (next: DatumSettings) => void;
  compoundZoneEnabled: boolean;
  onCompoundZoneChange: (enabled: boolean) => void;
  /** Layers + Measure (shown as the Layers accordion section) */
  elements: FacadeElement[];
  hiddenLayers: LayerId[];
  lockedLayers: LayerId[];
  onToggleHiddenLayer: (id: LayerId) => void;
  onToggleLockedLayer: (id: LayerId) => void;
  measureMode: boolean;
  onToggleMeasure: () => void;
  measurePoints: Array<{ x: number; y: number }>;
  onClearMeasure: () => void;
  /** Project Info / Zeeshan Ahmed branding (single source for all exports) */
  projectInfo: ProjectInfo;
  onProjectInfoChange: (next: ProjectInfo) => void;
}

const UPPER_FLOOR_OPTIONS = [0, 1, 2, 3, 4, 5] as const;

interface DatumFeetInchesInputProps {
  idPrefix: string;
  label: string;
  sublabel: string;
  dotColor: string;
  valueInches: number;
  minInches: number;
  maxInches: number;
  onChangeInches: (nextInches: number) => void;
}

function DatumFeetInchesInput({
  idPrefix,
  label,
  sublabel,
  dotColor,
  valueInches,
  minInches,
  maxInches,
  onChangeInches,
}: DatumFeetInchesInputProps) {
  const feet = Math.floor(valueInches / 12);
  const inches = valueInches % 12;

  const [rawFeet, setRawFeet] = useState<string>(String(feet));
  const [rawInches, setRawInches] = useState<string>(String(inches));
  const feetRef = useRef<HTMLInputElement>(null);
  const inchesRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (document.activeElement !== feetRef.current) {
      setRawFeet(String(Math.floor(valueInches / 12)));
    }
    if (document.activeElement !== inchesRef.current) {
      setRawInches(String(valueInches % 12));
    }
  }, [valueInches]);

  const commitValue = (ftText: string, inText: string) => {
    const parsedFt = ftText.trim() === '' ? 0 : Number.parseInt(ftText, 10);
    const parsedIn = inText.trim() === '' ? 0 : Number.parseInt(inText, 10);
    if (!Number.isFinite(parsedFt) || !Number.isFinite(parsedIn)) return null;
    const total = Math.max(
      minInches,
      Math.min(maxInches, parsedFt * 12 + parsedIn)
    );
    onChangeInches(total);
    return total;
  };
  const syncRaw = (total: number) => {
    setRawFeet(String(Math.floor(total / 12)));
    setRawInches(String(total % 12));
  };
  const handleBlur = () => {
    const committed = commitValue(rawFeet, rawInches);
    syncRaw(committed ?? valueInches);
  };
  const handleKeyDown = (unit: 'ft' | 'in') => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const c = commitValue(rawFeet, rawInches); if (c !== null) syncRaw(c); e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      syncRaw(valueInches); e.currentTarget.blur();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const step = unit === 'ft' ? 12 : e.shiftKey ? 6 : 1;
      const next = Math.max(minInches, Math.min(maxInches, valueInches + (e.key === 'ArrowUp' ? step : -step)));
      onChangeInches(next); syncRaw(next);
    }
  };

  return (
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: dotColor }}
            aria-hidden="true"
          />
          <label
            htmlFor={`${idPrefix}-ft`}
            className="text-xs font-medium text-slate-800 truncate"
          >
            {label}
          </label>
        </div>
        <div className="text-[10.5px] text-slate-500 pl-3.5">{sublabel}</div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <div className="relative">
          <input
            ref={feetRef}
            id={`${idPrefix}-ft`}
            type="text"
            inputMode="numeric"
            value={rawFeet}
            onChange={(e) => {
              const v = e.target.value;
              if (!/^\d*$/.test(v)) return;
              setRawFeet(v);
              if (v !== '') commitValue(v, rawInches);
            }}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown('ft')}
            aria-label={`${label} feet`}
            className="w-12 h-8 pl-2 pr-4 rounded-md bg-white border border-slate-300 font-mono tabular-nums text-xs font-medium text-slate-900 text-right focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
          />
          <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 font-mono text-[11px] text-slate-400">
            &apos;
          </span>
        </div>
        <div className="relative">
          <input
            ref={inchesRef}
            id={`${idPrefix}-in`}
            type="text"
            inputMode="numeric"
            value={rawInches}
            onChange={(e) => {
              const v = e.target.value;
              if (!/^\d*$/.test(v)) return;
              setRawInches(v);
              if (v !== '') commitValue(rawFeet, v);
            }}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown('in')}
            aria-label={`${label} inches`}
            className="w-12 h-8 pl-2 pr-4 rounded-md bg-white border border-slate-300 font-mono tabular-nums text-xs font-medium text-slate-900 text-right focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
          />
          <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 font-mono text-[11px] text-slate-400">
            &quot;
          </span>
        </div>
      </div>
    </div>
  );
}

type LeftSectionId =
  | 'presets'
  | 'project'
  | 'library'
  | 'layers'
  | 'plot'
  | 'floors'
  | 'walls'
  | 'datum'
  | 'snapshots'
  | 'heights';

/**
 * One collapsible left-panel section. Only one section is open at a time
 * (state lives in ControlPanel); the heading always shows its item count.
 */
function LeftSection({
  id,
  title,
  count,
  open,
  onToggle,
  children,
}: {
  id: LeftSectionId;
  title: string;
  count?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section
      className="border-b border-slate-200"
      data-testid={`left-section-${id}`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={`left-section-body-${id}`}
        className="w-full flex items-center gap-2 px-5 py-3 text-left hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D4ED8]"
      >
        {open ? (
          <ChevronDown
            className="w-4 h-4 text-slate-500 shrink-0"
            aria-hidden="true"
          />
        ) : (
          <ChevronRight
            className="w-4 h-4 text-slate-500 shrink-0"
            aria-hidden="true"
          />
        )}
        <span className="fs-panel-heading flex-1 min-w-0 truncate">{title}</span>
        {count ? (
          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 font-mono tabular-nums text-[11px] font-medium text-slate-600">
            {count}
          </span>
        ) : null}
      </button>
      {open && (
        <div id={`left-section-body-${id}`} className="px-5 pb-5">
          {children}
        </div>
      )}
    </section>
  );
}


const ElementLibraryCard = memo(function ElementLibraryCard({ kind, name, sizeSummary, isDragging, isFav, onPointerDown, onActivate, onToggleFav }: {
  kind: ElementKind; name: string; sizeSummary: string; isDragging: boolean; isFav: boolean;
  onPointerDown: (kind: ElementKind, e: ReactPointerEvent<HTMLButtonElement>) => void;
  onActivate?: (kind: ElementKind) => void;
  onToggleFav: (kind: ElementKind) => void;
}) {
  return (
    <div className={`min-w-0 flex flex-col items-center text-center p-2.5 rounded-md border transition-colors select-none ${isDragging ? 'border-[#1D4ED8] bg-[#EFF6FF]' : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'}`}>
      <button type="button" onPointerDown={(e) => onPointerDown(kind, e)} style={{ touchAction: 'none' }}
        aria-label={`Add ${name} to elevation`}
        onClick={(e) => { if (e.detail === 0) onActivate?.(kind); }}
        className="w-full flex flex-col items-center cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded">
        <span className="mb-1.5 flex items-center justify-center"><ElementThumbnail kind={kind} /></span>
        <span className="w-full text-xs font-medium text-slate-900 leading-tight">{name}</span>
        <span className="mt-0.5 font-mono tabular-nums text-[10.5px] text-slate-500 whitespace-nowrap">{sizeSummary}</span>
      </button>
      <button type="button" aria-pressed={isFav} aria-label={isFav ? `Remove ${name} from favourites` : `Add ${name} to favourites`} title="Favourite"
        onClick={() => onToggleFav(kind)}
        className={`mt-1 inline-flex items-center gap-1 text-[10px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded ${isFav ? 'text-amber-600' : 'text-slate-400 hover:text-amber-600'}`}>
        <Star className="w-3 h-3" fill={isFav ? 'currentColor' : 'none'} aria-hidden="true" />
        {isFav ? 'Favourite' : 'Add favourite'}
      </button>
    </div>
  );
});

export function ControlPanel({
  plotWidthFeet,
  frontWidthFeet,
  depthFeet,
  sideLabel = 'Front',
  onPlotWidthChange,
  upperFloors,
  onUpperFloorsChange,
  buildingGeometry,
  onBuildingGeometryChange,
  parapetStyle,
  onParapetStyleChange,
  parapetColors,
  onParapetColorsChange,
  model,
  floorColors,
  floorFinishes,
  floorMaterials,
  onFloorLibraryMaterialChange,
  activeFloorIndex,
  onSelectFloor,
  onFloorColorChange,
  onFloorFinishChange,
  onFloorMaterialChange,
  onLibraryItemPointerDown,
  onLibraryItemActivate,
  activeDragKind,
  onSelectPreset,
  userPresets,
  onSaveUserPreset,
  onApplyUserPreset,
  onDeleteUserPreset,
  snapshots,
  onSaveSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
  datumSettings,
  onDatumSettingsChange,
  compoundZoneEnabled,
  onCompoundZoneChange,
  elements,
  hiddenLayers,
  lockedLayers,
  onToggleHiddenLayer,
  onToggleLockedLayer,
  measureMode,
  onToggleMeasure,
  measurePoints,
  onClearMeasure,
  projectInfo,
  onProjectInfoChange,
}: ControlPanelProps) {
  const [rawWidth, setRawWidth] = useState<string>(String(plotWidthFeet));
  const [widthWarning, setWidthWarning] = useState<string | null>(null);
  const widthInputRef = useRef<HTMLInputElement>(null);

  const [librarySearch, setLibrarySearch] = useState<string>('');
  const [favOnly, setFavOnly] = useState<boolean>(false);
  const [favKinds, setFavKinds] = useState<string[]>(() => {
    // Corrupted / non-array storage must never white-screen the app (C1):
    // only an array of strings is accepted, anything else resets to [].
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem('facade-fav-elements') ?? '[]');
      return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [];
    } catch { return []; }
  });
  const toggleFav = (kind: string) => setFavKinds((prev) => {
    const safePrev = Array.isArray(prev) ? prev : [];
    const next = safePrev.includes(kind) ? safePrev.filter((k) => k !== kind) : [...safePrev, kind];
    try { localStorage.setItem('facade-fav-elements', JSON.stringify(next)); } catch { /* private mode */ }
    return next;
  });
  const [presetName, setPresetName] = useState<string>('');
  const [snapshotName, setSnapshotName] = useState<string>('');
  /** Left-panel accordion: one section open at a time; Presets first. */
  const [openSection, setOpenSection] = useState<LeftSectionId | null>(
    'presets'
  );
  const toggleSection = (id: LeftSectionId) =>
    setOpenSection((prev) => (prev === id ? null : id));
  // Ribbon shortcuts (Design / Elements / Materials in the top toolbar)
  // open the matching left-panel section and scroll it into view, so
  // Materials is one tap away instead of buried in an accordion.
  useEffect(() => {
    const onOpenSection = (event: Event) => {
      const id = (event as CustomEvent<LeftSectionId>).detail;
      if (!id) return;
      setOpenSection(id);
      window.setTimeout(() => {
        document
          .querySelector(`[data-testid="left-section-${id}"]`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    };
    window.addEventListener('facade-open-section', onOpenSection);
    return () => window.removeEventListener('facade-open-section', onOpenSection);
  }, []);
  /** Preset sub-groups: one open at a time; New presets sit right below Built-in. */
  const [openPresetGroup, setOpenPresetGroup] = useState<
    'hero' | 'builtin' | 'new' | 'mine' | null
  >('hero');
  const togglePresetGroup = (group: 'hero' | 'builtin' | 'new' | 'mine') =>
    setOpenPresetGroup((prev) => (prev === group ? null : group));
  const [expandedCategories, setExpandedCategories] = useState<
    Record<ElementCategoryId, boolean>
  >(() => ({
    windows: true,
    doors: false,
    'gates-compound': false,
    balconies: false,
    'balcony-templates': true,
    'railings-parapet': false,
    'cladding-panels': false,
    'roof-terrace': false,
    'structural-projections': false,
    extras: false,
    'depth-3d-look': true,
    'corner-slant': true,
  }));

  const normalizedSearch = librarySearch.trim().toLowerCase();
  const favKindSet = useMemo(() => new Set(favKinds), [favKinds]);
  const filteredCategoryGroups = useMemo(() => {
    if (!normalizedSearch && !favOnly) {
      return ELEMENT_LIBRARY_BY_CATEGORY;
    }
    // One shared match predicate for favourites and normal search (C13):
    // category label, name, kind id and size all match the same way.
    return ELEMENT_LIBRARY_BY_CATEGORY.map((group) => {
      const categoryMatches =
        Boolean(normalizedSearch) &&
        group.label.toLowerCase().includes(normalizedSearch);
      const items = group.items.filter((item) => {
        if (favOnly && !favKindSet.has(item.kind)) return false;
        if (!normalizedSearch || categoryMatches) return true;
        return (
          item.name.toLowerCase().includes(normalizedSearch) ||
          item.kind.toLowerCase().includes(normalizedSearch) ||
          item.sizeSummary.toLowerCase().includes(normalizedSearch)
        );
      });
      return { ...group, items };
    }).filter((group) => group.items.length > 0);
  }, [normalizedSearch, favOnly, favKindSet]);

  const allCategoriesExpanded = ELEMENT_CATEGORIES.every(
    (cat) => expandedCategories[cat.id]
  );

  const toggleCategory = (categoryId: ElementCategoryId) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [categoryId]: !prev[categoryId],
    }));
  };

  const handleToggleAllCategories = () => {
    const nextValue = !allCategoriesExpanded;
    setExpandedCategories({
      windows: nextValue,
      doors: nextValue,
      'gates-compound': nextValue,
      balconies: nextValue,
      'balcony-templates': nextValue,
      'railings-parapet': nextValue,
      'cladding-panels': nextValue,
      'roof-terrace': nextValue,
      'structural-projections': nextValue,
      extras: nextValue,
      'depth-3d-look': nextValue,
      'corner-slant': nextValue,
    });
  };

  // Only sync local text buffer when plotWidthFeet changes from outside while input is NOT focused
  useEffect(() => {
    if (document.activeElement !== widthInputRef.current) {
      setRawWidth(String(plotWidthFeet));
      setWidthWarning(null);
    }
  }, [plotWidthFeet]);

  const handleWidthInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    // Allow digits and at most one decimal point while typing
    if (!/^\d*\.?\d*$/.test(val)) return;

    setRawWidth(val);

    if (val === '' || val === '.') {
      setWidthWarning(null);
      return;
    }

    const parsed = Number.parseFloat(val);
    if (Number.isNaN(parsed) || parsed <= 0) {
      setWidthWarning('Enter a positive width in feet.');
      return;
    }

    if (parsed > MAX_PLOT_WIDTH_FT) {
      setWidthWarning(`Maximum plot width is ${MAX_PLOT_WIDTH_FT} ft.`);
      return;
    }

    setWidthWarning(null);
    // Apply exact typed width directly without overwriting the user's input text
    onPlotWidthChange(parsed);
  };

  const handleWidthBlur = () => {
    const parsed = Number.parseFloat(rawWidth);
    if (Number.isNaN(parsed) || parsed < MIN_PLOT_WIDTH_FT) {
      setRawWidth(String(plotWidthFeet));
      setWidthWarning(null);
      return;
    }
    const clamped = Math.min(MAX_PLOT_WIDTH_FT, Math.max(MIN_PLOT_WIDTH_FT, parsed));
    const exact = Math.round(clamped * 100) / 100;
    onPlotWidthChange(exact);
    setRawWidth(String(exact));
    setWidthWarning(null);
  };

  const handleWidthKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const next = Math.min(MAX_PLOT_WIDTH_FT, Math.floor(plotWidthFeet) + 1);
      onPlotWidthChange(next);
      setRawWidth(String(next));
      setWidthWarning(null);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = Math.max(MIN_PLOT_WIDTH_FT, Math.ceil(plotWidthFeet) - 1);
      onPlotWidthChange(next);
      setRawWidth(String(next));
      setWidthWarning(null);
    }
  };

  const handlePresetWidth = (ft: number) => {
    onPlotWidthChange(ft);
    setRawWidth(String(ft));
    setWidthWarning(null);
  };

  const canRemoveFloor = upperFloors > MIN_UPPER_FLOORS;
  const canAddFloor = upperFloors < MAX_UPPER_FLOORS;

  const renderPresetButton = (preset: (typeof STARTER_PRESETS)[number]) => (
    <button key={preset.id} type="button" onClick={() => onSelectPreset(preset.id)} title={`${preset.name} — ${preset.subtitle}`}
      className="group min-w-0 text-left p-2.5 rounded-lg border border-slate-200/90 bg-slate-50/60 hover:border-[#1D4ED8]/50 hover:bg-white hover:shadow-xs active:bg-[#EFF6FF] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]">
      <div className="flex items-center gap-1 mb-1.5" aria-hidden="true">
        <span className="w-3.5 h-2 rounded-xs border border-slate-300/80" style={{ backgroundColor: preset.swatches[0] }} />
        <span className="w-3.5 h-2 rounded-xs border border-slate-300/80" style={{ backgroundColor: preset.swatches[1] }} />
      </div>
      <div className="text-[11.5px] font-semibold text-slate-900 leading-snug truncate group-hover:text-[#1D4ED8]">{preset.name}</div>
      <div className="mt-0.5 text-[10px] leading-tight text-slate-500 line-clamp-1">{preset.subtitle}</div>
    </button>
  );

  return (
    <aside
      className="w-full lg:w-[272px] xl:w-[288px] shrink-0 bg-white border-t lg:border-t-0 lg:border-r border-slate-200 flex flex-col lg:overflow-y-auto"
      aria-label="Elevation controls and element library"
    >
      <div className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs border-b border-slate-200 p-1.5">
        <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-200/70 p-0.5" role="tablist" aria-label="Studio panel sections">
          {([{ id: 'presets' as LeftSectionId, label: 'Presets' },{ id: 'library' as LeftSectionId, label: 'Elements' },{ id: 'walls' as LeftSectionId, label: 'Materials' },{ id: 'floors' as LeftSectionId, label: 'Building' }]).map((tab) => {
            const active = tab.id === 'floors' ? ['floors','plot','datum','layers','project','snapshots','heights'].includes(openSection ?? '') : openSection === tab.id;
            return <button key={tab.id} type="button" role="tab" aria-selected={active} onClick={() => setOpenSection(tab.id)} className={`h-7 rounded-md text-[11px] font-semibold transition-all ${active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>{tab.label}</button>;
          })}
        </div>
      </div>
      {/* Presets accordion section (open by default) */}
      <LeftSection
        id="presets"
        title="Design — Presets"
        count={`${STARTER_PRESETS.length}`}
        open={openSection === 'presets'}
        onToggle={() => toggleSection('presets')}
      >
        <p className="text-xs text-slate-500 mb-3">
          Load a finished elevation to edit or customize.
        </p>

        <div className="space-y-2">
          <div className="rounded-md border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => togglePresetGroup('hero')}
              aria-expanded={openPresetGroup === 'hero'}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 bg-slate-50 hover:bg-slate-100/90 transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D4ED8]"
            >
              <span className="text-xs font-semibold text-slate-800">
                Hero Presets
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                <span className="font-mono tabular-nums text-[11px] font-medium text-slate-500">
                  {STARTER_PRESETS.filter((p) => p.category === 'Hero Presets').length}
                </span>
                {openPresetGroup === 'hero' ? (
                  <ChevronDown
                    className="w-3.5 h-3.5 text-slate-500"
                    aria-hidden="true"
                  />
                ) : (
                  <ChevronRight
                    className="w-3.5 h-3.5 text-slate-500"
                    aria-hidden="true"
                  />
                )}
              </span>
            </button>
            {openPresetGroup === 'hero' && (
              <div className="p-2 grid grid-cols-2 gap-2 border-t border-slate-200">
                {STARTER_PRESETS.filter((p) => p.category === 'Hero Presets').map(renderPresetButton)}
              </div>
            )}
          </div>

          <div className="rounded-md border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => togglePresetGroup('builtin')}
              aria-expanded={openPresetGroup === 'builtin'}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 bg-slate-50 hover:bg-slate-100/90 transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D4ED8]"
            >
              <span className="text-xs font-semibold text-slate-800">
                Built-in presets
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                <span className="font-mono tabular-nums text-[11px] font-medium text-slate-500">
                  {Math.min(12, STARTER_PRESETS.filter((p) => p.category !== 'Hero Presets').length)}
                </span>
                {openPresetGroup === 'builtin' ? (
                  <ChevronDown
                    className="w-3.5 h-3.5 text-slate-500"
                    aria-hidden="true"
                  />
                ) : (
                  <ChevronRight
                    className="w-3.5 h-3.5 text-slate-500"
                    aria-hidden="true"
                  />
                )}
              </span>
            </button>
            {openPresetGroup === 'builtin' && (
              <div className="p-2 grid grid-cols-2 gap-2 border-t border-slate-200">
                {STARTER_PRESETS.filter((p) => p.category !== 'Hero Presets').slice(0, 12).map(renderPresetButton)}
              </div>
            )}
          </div>

          <div className="rounded-md border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => togglePresetGroup('new')}
              aria-expanded={openPresetGroup === 'new'}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 bg-slate-50 hover:bg-slate-100/90 transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D4ED8]"
            >
              <span className="text-xs font-semibold text-slate-800">
                New presets
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                <span className="font-mono tabular-nums text-[11px] font-medium text-slate-500">
                  {Math.max(0, STARTER_PRESETS.filter((p) => p.category !== 'Hero Presets').length - 12)}
                </span>
                {openPresetGroup === 'new' ? (
                  <ChevronDown
                    className="w-3.5 h-3.5 text-slate-500"
                    aria-hidden="true"
                  />
                ) : (
                  <ChevronRight
                    className="w-3.5 h-3.5 text-slate-500"
                    aria-hidden="true"
                  />
                )}
              </span>
            </button>
            {openPresetGroup === 'new' && (
              <div className="p-2 grid grid-cols-2 gap-2 border-t border-slate-200">
                {STARTER_PRESETS.filter((p) => p.category !== 'Hero Presets').slice(12).map(renderPresetButton)}
              </div>
            )}
          </div>

          <div className="rounded-md border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => togglePresetGroup('mine')}
              aria-expanded={openPresetGroup === 'mine'}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 bg-slate-50 hover:bg-slate-100/90 transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D4ED8]"
            >
              <span className="text-xs font-semibold text-slate-800">
                My presets
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                <span className="font-mono tabular-nums text-[11px] font-medium text-slate-500">
                  {userPresets.length}
                </span>
                {openPresetGroup === 'mine' ? (
                  <ChevronDown
                    className="w-3.5 h-3.5 text-slate-500"
                    aria-hidden="true"
                  />
                ) : (
                  <ChevronRight
                    className="w-3.5 h-3.5 text-slate-500"
                    aria-hidden="true"
                  />
                )}
              </span>
            </button>
            {openPresetGroup === 'mine' && (
              <div className="p-2 border-t border-slate-200">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!presetName.trim()) return;
            onSaveUserPreset(presetName.trim());
            setPresetName('');
          }}
          className="flex items-center gap-2 mb-2"
        >
          <input
            type="text"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Save current as preset…"
            aria-label="New preset name"
            className="flex-1 min-w-0 h-9 px-2.5 rounded-md bg-white border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
          />
          <button
            type="submit"
            disabled={!presetName.trim()}
            className="h-9 px-3 rounded-md bg-[#1D4ED8] text-xs font-medium text-white shrink-0 hover:bg-[#1E40AF] disabled:opacity-45 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            Save preset
          </button>
        </form>
        {userPresets.length === 0 ? (
          <p className="text-[11px] text-slate-500">
            No saved presets yet — type a name above to save the current elevation.
          </p>
        ) : (
          <div className="space-y-1.5" data-testid="my-presets-list">
            {userPresets.map((preset) => (
              <div
                key={preset.id}
                className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5"
              >
                <button
                  type="button"
                  onClick={() => onApplyUserPreset(preset.id)}
                  className="flex-1 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded"
                >
                  <span className="block text-xs font-semibold text-slate-900 truncate">
                    {preset.name}
                  </span>
                  <span className="block text-[10.5px] text-slate-500">
                    {preset.slot.upperFloors === 1 ? 'G+1' : `G+${preset.slot.upperFloors}`} ·{' '}
                    {preset.slot.elements.length}{' '}
                    {preset.slot.elements.length === 1 ? 'element' : 'elements'} ·{' '}
                    {new Date(preset.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteUserPreset(preset.id)}
                  aria-label={`Delete preset ${preset.name}`}
                  className="w-7 h-7 rounded-md text-slate-400 hover:text-red-700 hover:bg-red-50 inline-flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
              </div>
            )}
          </div>
        </div>
      </LeftSection>

      {/* Project Info / Zeeshan Ahmed branding — single source for every export */}
      <LeftSection
        id="project"
        title="Project Info"
        count={projectInfo.projectName ? projectInfo.projectName : 'by Zeeshan Ahmed'}
        open={openSection === 'project'}
        onToggle={() => toggleSection('project')}
      >
        <ProjectInfoForm info={projectInfo} onChange={onProjectInfoChange} />
      </LeftSection>

      {/* Section 1: Element Library (Drag onto canvas or click to place) */}
      <LeftSection
        id="library"
        title="Elements — Library"
        count={`${ELEMENT_LIBRARY.length} items`}
        open={openSection === 'library'}
        onToggle={() => toggleSection('library')}
      >
        <p className="text-xs text-slate-500 mb-3">
          Drag any element onto the elevation, or tap to add.
        </p>

        {/* Search & Expand/Collapse controls */}
        <div className="flex items-center gap-2 mb-3">
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={librarySearch}
              onChange={(e) => setLibrarySearch(e.target.value)}
              placeholder="Search elements..."
              aria-label="Search element library"
              className="w-full h-9 pl-8 pr-7 rounded-md bg-white border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
            />
            {librarySearch && (
              <button
                type="button"
                onClick={() => setLibrarySearch('')}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setFavOnly((v) => !v)}
            aria-pressed={favOnly}
            aria-label="Show favourite elements only"
            title="Favourites only"
            className={`shrink-0 h-8 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${favOnly ? 'border-amber-300 bg-amber-50 text-amber-700' : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'}`}
          >
            <Star className="w-3.5 h-3.5" fill={favOnly ? 'currentColor' : 'none'} aria-hidden="true" />
            {favKinds.length}
          </button>
          {!normalizedSearch && !favOnly && (
            <button
              type="button"
              onClick={handleToggleAllCategories}
              className="shrink-0 h-8 px-2 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
            >
              {allCategoriesExpanded ? 'Collapse' : 'Expand'}
            </button>
          )}
        </div>

        {/* Collapsible Category Accordion */}
        {filteredCategoryGroups.length === 0 ? (
          <div className="py-6 px-3 text-center rounded-md border border-dashed border-slate-200 bg-slate-50/60">
            <p className="text-xs text-slate-500">
              No elements match "{librarySearch.trim()}".
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredCategoryGroups.map((group) => {
              const isExpanded = Boolean(normalizedSearch) || favOnly || expandedCategories[group.id];
              return (
                <div
                  key={group.id}
                  className="rounded-md border border-slate-200 bg-white overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleCategory(group.id)}
                    aria-expanded={isExpanded}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 bg-slate-50 hover:bg-slate-100/90 transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D4ED8]"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      {isExpanded ? (
                        <ChevronDown
                          className="w-3.5 h-3.5 text-slate-500 shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <ChevronRight
                          className="w-3.5 h-3.5 text-slate-500 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span className="text-xs font-semibold text-slate-800 truncate">
                        {group.label}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums text-[11px] font-medium text-slate-500 shrink-0">
                      {group.items.length}
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="p-2 border-t border-slate-200 bg-white grid grid-cols-2 gap-2">
                      {group.items.map((item) => (
                        <ElementLibraryCard key={item.kind} kind={item.kind} name={item.name} sizeSummary={item.sizeSummary}
                          isDragging={activeDragKind === item.kind} isFav={favKindSet.has(item.kind)}
                          onPointerDown={onLibraryItemPointerDown} onActivate={onLibraryItemActivate} onToggleFav={toggleFav} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </LeftSection>

      {/* Layers + Measure (RayonTools, embedded without card chrome) */}
      <LeftSection
        id="layers"
        title="Layers"
        count={`${LAYERS.length}`}
        open={openSection === 'layers'}
        onToggle={() => toggleSection('layers')}
      >
        <RayonTools
          bare
          elements={elements}
          hiddenLayers={hiddenLayers}
          lockedLayers={lockedLayers}
          onToggleHidden={onToggleHiddenLayer}
          onToggleLocked={onToggleLockedLayer}
          measureMode={measureMode}
          onToggleMeasure={onToggleMeasure}
          measurePoints={measurePoints}
          onClearMeasure={onClearMeasure}
        />
      </LeftSection>

      {/* Section 2: Plot Width */}
      <LeftSection
        id="plot"
        title={`${sideLabel} Width`}
        count={formatFeetToFeetInches(model.plotWidthFeet)}
        open={openSection === 'plot'}
        onToggle={() => toggleSection('plot')}
      >
        <label
          htmlFor="plot-width-input"
          className="mb-1.5 block text-xs font-medium text-slate-700"
        >
          {sideLabel} width in feet
        </label>

        <div className="relative flex items-center">
          <input
            ref={widthInputRef}
            id="plot-width-input"
            type="text"
            inputMode="decimal"
            value={rawWidth}
            onChange={handleWidthInputChange}
            onBlur={handleWidthBlur}
            onKeyDown={handleWidthKeyDown}
            aria-describedby="plot-width-hint"
            className="w-full h-10 pl-3 pr-10 rounded-md bg-white border border-slate-300 font-mono tabular-nums text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
            placeholder="23"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-3 text-xs font-medium text-slate-500"
          >
            ft
          </span>
        </div>

        {widthWarning && (
          <p
            id="plot-width-hint"
            role="status"
            className="mt-1.5 text-xs text-amber-700"
          >
            {widthWarning}
          </p>
        )}

        {/* Common Indian residential plot frontages */}
        <div className="mt-3">
          <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Common plot widths">
            {COMMON_PLOT_WIDTHS_FT.map((ft) => {
              const isActive = Math.abs(model.plotWidthFeet - ft) < 0.01;
              return (
                <button
                  key={ft}
                  type="button"
                  onClick={() => handlePresetWidth(ft)}
                  className={`h-8 rounded-md font-mono tabular-nums text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                    isActive
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900'
                  }`}
                >
                  {ft}&apos;
                </button>
              );
            })}
          </div>
        </div>
      </LeftSection>

      {/* Section 3: Floor Configuration (G+1 to G+5) */}
      <LeftSection
        id="floors"
        title="Floors"
        count={model.buildingCode}
        open={openSection === 'floors'}
        onToggle={() => toggleSection('floors')}
      >
        <p className="text-xs text-slate-500 mb-3.5">
          Ground + {upperFloors} upper {upperFloors === 1 ? 'floor' : 'floors'} · {model.totalStoreys} storeys
        </p>

        {/* Primary Add / Remove Floor Controls */}
        <div className="grid grid-cols-2 gap-2 mb-3">
          <button
            type="button"
            onClick={() => onUpperFloorsChange(upperFloors - 1)}
            disabled={!canRemoveFloor}
            aria-label="Remove upper floor"
            className="h-10 px-2.5 rounded-md border border-slate-300 bg-white text-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:bg-slate-50 active:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            <Minus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Remove Floor</span>
          </button>

          <button
            type="button"
            onClick={() => onUpperFloorsChange(upperFloors + 1)}
            disabled={!canAddFloor}
            aria-label="Add upper floor"
            className="h-10 px-2.5 rounded-md bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:bg-[#1E40AF] active:bg-[#1E3A8A] disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-[#1D4ED8] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Add Floor</span>
          </button>
        </div>

        {/* Direct G+1 to G+5 segmented selector */}
        <div
          className="grid grid-cols-6 gap-1 p-1 rounded-md bg-slate-100"
          role="group"
          aria-label="Select floor configuration"
        >
          {UPPER_FLOOR_OPTIONS.map((count) => {
            const active = upperFloors === count;
            return (
              <button
                key={count}
                type="button"
                onClick={() => onUpperFloorsChange(count)}
                aria-pressed={active}
                className={`h-8 rounded font-mono tabular-nums text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                G+{count}
              </button>
            );
          })}
        </div>

        <BuildingGeometryPanel
          frontWidthFeet={frontWidthFeet}
          depthFeet={depthFeet}
          upperFloors={upperFloors}
          onUpperFloorsChange={onUpperFloorsChange}
          geometry={buildingGeometry}
          onChange={onBuildingGeometryChange}
        />

        {/* Building Parapet Style */}
        <div className="mt-4 pt-3.5 border-t border-slate-100">
          <div className="flex items-baseline justify-between gap-2 mb-1.5">
            <label
              htmlFor="parapet-style-select"
              className="text-xs font-semibold text-slate-900"
            >
              Parapet style
            </label>
            <span className="font-mono tabular-nums text-[11px] text-slate-500">
              {formatInches(model.parapetHeightInches)}
            </span>
          </div>
          <select
            id="parapet-style-select"
            value={parapetStyle}
            onChange={(e) =>
              onParapetStyleChange(e.target.value as ParapetStyle)
            }
            className="w-full h-9 px-2.5 rounded-md bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
          >
            {PARAPET_STYLES.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.name}
              </option>
            ))}
          </select>
          {isParapet7(parapetStyle) && (
            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3" data-testid="parapet-colour-controls">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900">Parapet colours</span>
                <button type="button" onClick={() => onParapetColorsChange({})} className="text-[11px] font-semibold text-[#1D4ED8] hover:underline">Reset design colours</button>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {([['wing','Wing'],['centre','Centre'],['pier','Pier'],['accent','Accent'],['coping','Coping'],['light','Light']] as const).map(([key,label]) => {
                  const value = parapetColorValue(parapetStyle, parapetColors, key);
                  return (
                    <label key={key} className="text-[11px] font-medium text-slate-600">
                      {label}
                      <span className="mt-1 flex items-center gap-1.5 rounded-md border border-slate-300 bg-white p-1">
                        <input type="color" aria-label={`Parapet ${label} colour`} value={value} onChange={(e) => onParapetColorsChange({ ...(parapetColors ?? {}), [key]: e.target.value.toUpperCase() })} className="h-7 w-8 cursor-pointer rounded border-0 bg-transparent p-0" />
                        <span className="font-mono text-[10px] text-slate-500">{value}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Parapet colour combinations">
                {PARAPET_COMBOS.map((combo) => (
                  <button key={combo.name} type="button" onClick={() => onParapetColorsChange({ ...combo.colors })} className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-[#1D4ED8] hover:text-[#1D4ED8]">
                    <span className="flex -space-x-1">{[combo.colors.wing, combo.colors.centre, combo.colors.accent].map((c) => <span key={c} className="h-3 w-3 rounded-full border border-white" style={{ backgroundColor: c }} />)}</span>
                    {combo.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </LeftSection>

      {/* Section 4: Floor Wall Colours & Finishes */}
      <LeftSection
        id="walls"
        title="Materials"
        count={`${LIBRARY_MATERIALS.length} materials · ${model.floors.length} floors`}
        open={openSection === 'walls'}
        onToggle={() => toggleSection('walls')}
      >
        {(() => {
          const safeIndex = Math.min(activeFloorIndex, model.floors.length - 1);
          const activeFloor = model.floors[safeIndex] ?? model.floors[0];
          const activeWallColor =
            floorColors[activeFloor.index] ?? DEFAULT_WALL_COLOR;
          const activeWallFinish =
            floorFinishes[activeFloor.index] ?? DEFAULT_WALL_FINISH;

          return (
            <>
              <p className="text-xs text-slate-500 mb-3">
                {activeFloor.name} ·{' '}
                <span className="font-mono tabular-nums">{activeWallColor}</span>{' '}
                — pick a floor to set its base wall colour and finish.
              </p>

              {/* Floor selector strip with live wall swatch preview */}
              <div
                className="flex flex-wrap gap-1.5 mb-3.5"
                role="group"
                aria-label="Pick floor for wall colour and finish"
              >
                {model.floors.map((floor) => {
                  const isActive = floor.index === activeFloor.index;
                  const floorHex = floorColors[floor.index] ?? DEFAULT_WALL_COLOR;
                  return (
                    <button
                      key={floor.code}
                      type="button"
                      onClick={() => onSelectFloor(floor.index)}
                      aria-pressed={isActive}
                      className={`h-8 px-2.5 rounded-md border text-xs font-mono tabular-nums font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                        isActive
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="w-3 h-3 rounded-[2px] border border-slate-300 shrink-0"
                        style={{ backgroundColor: floorHex }}
                      />
                      <span>{floor.code}</span>
                    </button>
                  );
                })}
              </div>

              {model.floors.length > 1 && (
                <button type="button" className="mb-3.5 h-8 px-2.5 rounded-md border border-slate-300 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  onClick={() => { const activeLibMat = floorMaterials?.[activeFloor.index]; model.floors.forEach((f) => { if (f.index === activeFloor.index) return; onFloorMaterialChange(f.index, activeWallColor, activeWallFinish); if (activeLibMat) onFloorLibraryMaterialChange(f.index, activeLibMat); }); }}>
                  Apply {activeFloor.name} material to all floors
                </button>
              )}

              <ColourControl
                key={activeFloor.index}
                idPrefix={`floor-wall-color-${activeFloor.index}`}
                value={activeWallColor}
                onChange={(exactHex) =>
                  onFloorColorChange(activeFloor.index, exactHex)
                }
                onSelectMaterial={(swatch: MaterialSwatch) =>
                  onFloorMaterialChange(
                    activeFloor.index,
                    swatch.hex,
                    swatch.finish
                  )
                }
                ariaLabel={`${activeFloor.name} wall colour and material`}
              />

              {/* Per-floor wall finish selector */}
              <div className="mt-3.5 pt-3 border-t border-slate-100">
                <div className="flex items-baseline justify-between gap-2 mb-1.5">
                  <label
                    htmlFor={`floor-wall-finish-${activeFloor.index}`}
                    className="text-xs font-semibold text-slate-900"
                  >
                    Finish
                  </label>
                  <span className="text-[11px] text-slate-500">
                    {activeFloor.name}
                  </span>
                </div>
                <select
                  id={`floor-wall-finish-${activeFloor.index}`}
                  value={activeWallFinish}
                  onChange={(e) =>
                    onFloorFinishChange(
                      activeFloor.index,
                      e.target.value as WallFinish
                    )
                  }
                  aria-label={`${activeFloor.name} wall finish`}
                  className="w-full h-9 px-2.5 rounded-md bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
                >
                  {WALL_FINISHES.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.name}
                    </option>
                  ))}
                </select>
              </div>

              <MaterialLibraryPanel
                floorName={activeFloor.name}
                assignment={floorMaterials?.[activeFloor.index]}
                onApply={(assignment) =>
                  onFloorLibraryMaterialChange(activeFloor.index, assignment)
                }
              />
            </>
          );
        })()}
      </LeftSection>

      {/* Section 5: Datum Settings & Canvas Guide Lines */}
      <LeftSection
        id="datum"
        title="Datum Settings"
        open={openSection === 'datum'}
        onToggle={() => toggleSection('datum')}
      >
        {(datumSettings.plinthHeightInches !== PLINTH_INCHES ||
          datumSettings.sillHeightInches !== DEFAULT_SILL_INCHES ||
          datumSettings.lintelHeightInches !== DEFAULT_LINTEL_INCHES) && (
          <div className="mb-3 flex justify-end">
            <button
              type="button"
              onClick={() => {
                const defaults = getDefaultDatumSettings();
                onDatumSettingsChange({
                  ...datumSettings,
                  plinthHeightInches: defaults.plinthHeightInches,
                  sillHeightInches: defaults.sillHeightInches,
                  lintelHeightInches: defaults.lintelHeightInches,
                });
              }}
              className="text-[11px] font-medium text-[#1D4ED8] hover:text-[#1E40AF] transition-colors focus-visible:outline-none focus-visible:underline"
            >
              Reset
            </button>
          </div>
        )}

        <div className="space-y-2.5">
          <DatumFeetInchesInput
            idPrefix="datum-plinth"
            label="Plinth height"
            sublabel="Above GL"
            dotColor="#D97706"
            valueInches={datumSettings.plinthHeightInches}
            minInches={MIN_PLINTH_INCHES}
            maxInches={MAX_PLINTH_INCHES}
            onChangeInches={(nextInches) =>
              onDatumSettingsChange({
                ...datumSettings,
                plinthHeightInches: clampPlinthInches(nextInches),
              })
            }
          />
          <DatumFeetInchesInput
            idPrefix="datum-sill"
            label="Standard sill"
            sublabel="Above FFL"
            dotColor="#0D9488"
            valueInches={datumSettings.sillHeightInches}
            minInches={MIN_SILL_INCHES}
            maxInches={MAX_SILL_INCHES}
            onChangeInches={(nextInches) =>
              onDatumSettingsChange({
                ...datumSettings,
                sillHeightInches: clampSillInches(nextInches),
              })
            }
          />
          <DatumFeetInchesInput
            idPrefix="datum-lintel"
            label="Standard lintel"
            sublabel="Above FFL"
            dotColor="#7C3AED"
            valueInches={datumSettings.lintelHeightInches}
            minInches={MIN_LINTEL_INCHES}
            maxInches={MAX_LINTEL_INCHES}
            onChangeInches={(nextInches) =>
              onDatumSettingsChange({
                ...datumSettings,
                lintelHeightInches: clampLintelInches(nextInches),
              })
            }
          />
        </div>

        {/* Canvas guide line visibility toggles */}
        <div className="mt-3.5 pt-3 border-t border-slate-100">
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-slate-900">
              Canvas Guide Lines
            </span>
            <span className="text-[10.5px] text-slate-500">
              Canvas only
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                {
                  key: 'showPlinthGuide',
                  label: 'Plinth',
                  dotColor: '#D97706',
                  active: datumSettings.showPlinthGuide,
                },
                {
                  key: 'showSillGuide',
                  label: 'Sill',
                  dotColor: '#0D9488',
                  active: datumSettings.showSillGuide,
                },
                {
                  key: 'showLintelGuide',
                  label: 'Lintel',
                  dotColor: '#7C3AED',
                  active: datumSettings.showLintelGuide,
                },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={item.active}
                onClick={() =>
                  onDatumSettingsChange({
                    ...datumSettings,
                    [item.key]: !item.active,
                  })
                }
                className={`h-8 px-2 rounded-md border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-1 ${
                  item.active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: item.dotColor }}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Compound Zone toggle (front boundary strip below GL for compound wall, gates & pillars) */}
        <div className="mt-3.5 pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900">
                Compound Zone
              </div>
              <p className="text-[10.5px] leading-snug text-slate-500 mt-0.5">
                Front ground-level strip for walls, gates &amp; pillars. Placed
                elements always export.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onCompoundZoneChange(!compoundZoneEnabled)}
              aria-pressed={compoundZoneEnabled}
              className={`h-8 px-3 rounded-md border text-xs font-medium shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-1 ${
                compoundZoneEnabled
                  ? 'bg-[#1D4ED8] text-white border-[#1D4ED8] hover:bg-[#1E40AF]'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {compoundZoneEnabled ? 'On' : 'Off'}
            </button>
          </div>
        </div>
      </LeftSection>

      {/* Snapshots: named full-option saves with restore / delete */}
      <LeftSection
        id="snapshots"
        title="Snapshots"
        count={`${snapshots.length} saved`}
        open={openSection === 'snapshots'}
        onToggle={() => toggleSection('snapshots')}
      >
        <p className="text-xs text-slate-500 mb-3">
          Save this option exactly as it is, restore it later.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!snapshotName.trim()) return;
            onSaveSnapshot(snapshotName.trim());
            setSnapshotName('');
          }}
          className="flex items-center gap-2 mb-2"
        >
          <input
            type="text"
            value={snapshotName}
            onChange={(e) => setSnapshotName(e.target.value)}
            placeholder="Snapshot name…"
            aria-label="New snapshot name"
            className="flex-1 min-w-0 h-9 px-2.5 rounded-md bg-white border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
          />
          <button
            type="submit"
            disabled={!snapshotName.trim()}
            className="h-9 px-3 rounded-md bg-[#1D4ED8] text-xs font-medium text-white shrink-0 hover:bg-[#1E40AF] disabled:opacity-45 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            Save snapshot
          </button>
        </form>
        {snapshots.length === 0 ? (
          <p className="text-[11px] text-slate-500">
            No snapshots yet — restoring a snapshot replaces the current option.
          </p>
        ) : (
          <div className="space-y-1.5" data-testid="snapshots-list">
            {snapshots.map((snap) => (
              <div
                key={snap.id}
                className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5"
              >
                <button
                  type="button"
                  onClick={() => onRestoreSnapshot(snap.id)}
                  className="flex-1 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded"
                >
                  <span className="block text-xs font-semibold text-slate-900 truncate">
                    {snap.name}
                  </span>
                  <span className="block text-[10.5px] text-slate-500">
                    {snap.slot.upperFloors === 1 ? 'G+1' : `G+${snap.slot.upperFloors}`} ·{' '}
                    {snap.slot.elements.length}{' '}
                    {snap.slot.elements.length === 1 ? 'element' : 'elements'} ·{' '}
                    {new Date(snap.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteSnapshot(snap.id)}
                  aria-label={`Delete snapshot ${snap.name}`}
                  className="w-7 h-7 rounded-md text-slate-400 hover:text-red-700 hover:bg-red-50 inline-flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </LeftSection>

      {/* Section 6: Standard Vertical Schedule */}
      <LeftSection
        id="heights"
        title="Standard Heights"
        open={openSection === 'heights'}
        onToggle={() => toggleSection('heights')}
      >
        <dl className="divide-y divide-slate-100 text-xs">
          <div className="py-1.5 flex items-center justify-between gap-4">
            <dt className="text-slate-600">Plinth above GL</dt>
            <dd className="font-mono tabular-nums font-medium text-slate-900">
              {formatInches(model.plinthTopInches)}
            </dd>
          </div>
          <div className="py-1.5 flex items-center justify-between gap-4">
            <dt className="text-slate-600">Floor-to-ceiling</dt>
            <dd className="font-mono tabular-nums font-medium text-slate-900">
              {(()=>{const v=model.floors.map(f=>f.clearHeightInches);const lo=Math.min(...v),hi=Math.max(...v);return lo===hi?formatInches(lo):`${formatInches(lo)} – ${formatInches(hi)}`;})()}
            </dd>
          </div>
          <div className="py-1.5 flex items-center justify-between gap-4">
            <dt className="text-slate-600">Slab thickness</dt>
            <dd className="font-mono tabular-nums font-medium text-slate-900">
              {formatInches(SLAB_INCHES)}
            </dd>
          </div>
          <div className="py-1.5 flex items-center justify-between gap-4">
            <dt className="text-slate-600">Floor-to-floor</dt>
            <dd className="font-mono tabular-nums font-medium text-slate-900">
              {(()=>{const v=model.floors.map(f=>f.clearHeightInches+SLAB_INCHES);const lo=Math.min(...v),hi=Math.max(...v);return lo===hi?formatInches(lo):`${formatInches(lo)} – ${formatInches(hi)}`;})()}
            </dd>
          </div>
          <div className="py-1.5 flex items-center justify-between gap-4">
            <dt className="text-slate-600">Parapet above top slab</dt>
            <dd className="font-mono tabular-nums font-medium text-slate-900">
              {formatInches(model.parapetHeightInches)}
            </dd>
          </div>
        </dl>

        {/* Total Height Summary */}
        <div className="mt-3.5 pt-3.5 border-t border-slate-200 flex items-baseline justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-900">Total Height</div>
            <div className="text-[11px] text-slate-500">Ground level to parapet top</div>
          </div>
          <div className="font-mono tabular-nums text-base font-semibold text-[#1D4ED8]">
            {formatInches(model.totalHeightInches)}
          </div>
        </div>
      </LeftSection>
    </aside>
  );
}
