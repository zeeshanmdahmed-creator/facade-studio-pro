import {
  Download,
  Grid2X2,
  ImagePlus,
  LayoutTemplate,
  Printer,
  Sun,
  Trees,
  X,
} from 'lucide-react';
import type { ParapetColors } from '../lib/parapetDesigns';
import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArchSunSettings,
  DEFAULT_SUN_SETTINGS,
  LightingMode2D,
  RENDER_FINISH_2D_OPTIONS,
  RenderFinish2D,
  readStoredSunSettings,
} from '../lib/archDepthEngine';
import {
  DatumSettings,
  ParapetStyle,
  WallFinish,
  computeElevationModel,
  formatFeetToFeetInches,
  BuildingGeometryConfig,
} from '../lib/elevation';
import { FacadeElement, FacadeSide } from '../lib/elements';
import type { ProjectInfo } from '../lib/projectInfo';
import { ElevationCanvas } from './ElevationCanvas';
import type { FloorMaterialAssignment } from '../lib/materialLibrary';
import type { CustomCallout } from '../lib/storage';
import { useModalA11y } from './modalA11y';

export interface FourSideSheetModalProps {
  open: boolean;
  sideWidthsFeet: Record<FacadeSide, number>;
  upperFloors: number;
  buildingGeometry?: BuildingGeometryConfig;
  parapetStyle: ParapetStyle;
  parapetColors?: ParapetColors;
  floorColors: Record<number, string>;
  floorFinishes: Record<number, WallFinish>;
  floorMaterials?: Record<number, FloorMaterialAssignment>;
  elements: readonly FacadeElement[];
  datumSettings: DatumSettings;
  projectInfo: ProjectInfo;
  customCallouts?: CustomCallout[];
  gridLinesInches?: Partial<Record<FacadeSide, number[]>>;
  onClose: () => void;
}

type SheetLayoutMode = 'four-side' | 'elevation-plan';

const CARD_W = 540;
const CARD_H = 380;

const FOUR_SIDES: readonly { id: FacadeSide; title: string }[] = [
  { id: 'front', title: 'FRONT ELEVATION' },
  { id: 'rear', title: 'REAR ELEVATION' },
  { id: 'right', title: 'RIGHT SIDE ELEVATION' },
  { id: 'left', title: 'LEFT SIDE ELEVATION' },
] as const;

function svgNodeToImage(svgEl: SVGSVGElement): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone
      .querySelectorAll('[data-export-exclude="true"], [data-sheet-exclude="true"]')
      .forEach((node) => node.remove());
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');

    const serialized = new XMLSerializer().serializeToString(clone);
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function loadImageUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

export function FourSideSheetModal({
  open,
  sideWidthsFeet,
  upperFloors,
  buildingGeometry,
  parapetStyle,
  parapetColors,
  floorColors,
  floorFinishes,
  floorMaterials,
  elements,
  datumSettings,
  projectInfo,
  customCallouts,
  gridLinesInches,
  onClose,
}: FourSideSheetModalProps) {
  const [layoutMode, setLayoutMode] = useState<SheetLayoutMode>('four-side');
  // Gemini code defaulted to 'photoreal-2d'; live id is 'photoreal-daylight'.
  const [renderMode, setRenderMode] = useState<RenderFinish2D>('photoreal-daylight');
  const [lightingMode, setLightingMode] = useState<LightingMode2D>('day');
  const [showScene, setShowScene] = useState<boolean>(true);
  const [showDimensions, setShowDimensions] = useState<boolean>(false);
  const [floorPlanImg, setFloorPlanImg] = useState<{
    url: string;
    name: string;
  } | null>(null);
  const [exporting, setExporting] = useState<boolean>(false);

  const dialogRef = useModalA11y(open, onClose);
  const planInputRef = useRef<HTMLInputElement>(null);
  const cardHostRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    return () => {
      if (floorPlanImg?.url) {
        URL.revokeObjectURL(floorPlanImg.url);
      }
    };
  }, [floorPlanImg]);

  const sunSettings = useMemo<ArchSunSettings>(() => {
    const stored = readStoredSunSettings();
    return {
      ...stored,
      sunAngleDeg: stored.sunAngleDeg ?? DEFAULT_SUN_SETTINGS.sunAngleDeg,
      shadowIntensity: stored.shadowIntensity ?? DEFAULT_SUN_SETTINGS.shadowIntensity,
      lightingMode,
    };
  }, [lightingMode]);

  const modelsBySide = useMemo(
    () => ({
      front: computeElevationModel(
        sideWidthsFeet.front,
        upperFloors,
        datumSettings.plinthHeightInches,
        buildingGeometry
      ),
      rear: computeElevationModel(
        sideWidthsFeet.rear,
        upperFloors,
        datumSettings.plinthHeightInches,
        buildingGeometry
      ),
      left: computeElevationModel(
        sideWidthsFeet.left,
        upperFloors,
        datumSettings.plinthHeightInches,
        buildingGeometry
      ),
      right: computeElevationModel(
        sideWidthsFeet.right,
        upperFloors,
        datumSettings.plinthHeightInches,
        buildingGeometry
      ),
    }),
    [sideWidthsFeet, upperFloors, datumSettings.plinthHeightInches, buildingGeometry]
  );

  const elementsBySide = useMemo(
    () => ({
      front: elements.filter((el) => (el.side ?? 'front') === 'front'),
      rear: elements.filter((el) => el.side === 'rear'),
      left: elements.filter((el) => el.side === 'left'),
      right: elements.filter((el) => el.side === 'right'),
    }),
    [elements]
  );

  // Shared true architectural scale across all 4 cards so Front/Rear/Left/Right align 1:1
  const sharedPxPerInch = useMemo(() => {
    const maxWidthInches = Math.max(
      modelsBySide.front.plotWidthInches,
      modelsBySide.rear.plotWidthInches,
      modelsBySide.left.plotWidthInches,
      modelsBySide.right.plotWidthInches
    );
    const maxTopInches = elements.reduce(
      (max, el) => Math.max(max, el.yInches + el.heightInches),
      modelsBySide.front.totalHeightInches
    );
    const availW = CARD_W - 140;
    const availH = CARD_H - 108;
    return Math.min(availW / maxWidthInches, availH / maxTopInches);
  }, [modelsBySide, elements]);

  if (!open) return null;

  const projectTitle =
    projectInfo.projectName.trim() || 'Contemporary Residence';
  const noop = () => {};

  const handlePlanFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const nextUrl = URL.createObjectURL(file);
    setFloorPlanImg((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return { url: nextUrl, name: file.name };
    });
  };

  const handleExportPng = async () => {
    if (exporting) return;
    setExporting(true);

    try {
      const out = document.createElement('canvas');
      const ctx = out.getContext('2d');
      if (!ctx) return;

      if (layoutMode === 'four-side') {
        const W = 2400;
        const H = 1820;
        out.width = W;
        out.height = H;

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, W, H);

        // Header banner
        ctx.fillStyle = '#1E242B';
        ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(projectTitle.toUpperCase(), 72, 76);

        ctx.fillStyle = '#64748B';
        ctx.font = '500 20px "IBM Plex Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(
          `${modelsBySide.front.buildingCode} · FRONT ${formatFeetToFeetInches(sideWidthsFeet.front)} × DEPTH ${formatFeetToFeetInches(sideWidthsFeet.left)}`,
          W - 72,
          74
        );

        const padX = 72;
        const topY = 112;
        const gapX = 48;
        const gapY = 74;
        const cellW = Math.floor((W - padX * 2 - gapX) / 2);
        const cellH = Math.floor((H - topY - 120 - gapY) / 2);

        for (let i = 0; i < FOUR_SIDES.length; i++) {
          const item = FOUR_SIDES[i];
          const col = i % 2;
          const row = Math.floor(i / 2);
          const cx = padX + col * (cellW + gapX);
          const cy = topY + row * (cellH + gapY);

          const host = cardHostRefs.current[item.id];
          const svg = host?.querySelector('svg');
          if (svg) {
            const img = await svgNodeToImage(svg);
            ctx.drawImage(img, cx, cy, cellW, cellH);
          }

          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 2;
          ctx.strokeRect(cx, cy, cellW, cellH);

          ctx.fillStyle = '#1E242B';
          ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(item.title, cx + cellW / 2, cy + cellH + 40);
        }

        const slug = projectTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '');
        out.toBlob((blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${slug || 'facade'}-4-side-elevations-${renderMode}.png`;
          a.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 5000);
        }, 'image/png');
      } else {
        // Elevation + Floor Plan vertical architectural poster
        const W = 1800;
        const H = 2240;
        out.width = W;
        out.height = H;

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, W, H);

        const pad = 64;
        const elevH = 1040;
        const frontSvg = cardHostRefs.current['front-plan']?.querySelector('svg');
        if (frontSvg) {
          const elevImg = await svgNodeToImage(frontSvg);
          ctx.drawImage(elevImg, pad, pad, W - pad * 2, elevH);
        }
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 2;
        ctx.strokeRect(pad, pad, W - pad * 2, elevH);

        const dividerY = pad + elevH + 44;
        ctx.fillStyle = '#1E242B';
        ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          `${projectTitle.toUpperCase()} — FRONT ELEVATION & FLOOR PLAN`,
          W / 2,
          dividerY
        );

        const planTop = dividerY + 26;
        const planW = W - pad * 2;
        const planH = H - planTop - pad;

        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(pad, planTop, planW, planH);
        ctx.strokeStyle = '#CBD5E1';
        ctx.strokeRect(pad, planTop, planW, planH);

        if (floorPlanImg?.url) {
          const pImg = await loadImageUrl(floorPlanImg.url);
          const scale = Math.min(
            (planW - 40) / pImg.width,
            (planH - 40) / pImg.height
          );
          const dw = pImg.width * scale;
          const dh = pImg.height * scale;
          ctx.drawImage(
            pImg,
            pad + (planW - dw) / 2,
            planTop + (planH - dh) / 2,
            dw,
            dh
          );
        } else {
          ctx.fillStyle = '#94A3B8';
          ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(
            'Upload a 2D Floor Plan (PNG / JPG) to composite below the elevation',
            W / 2,
            planTop + planH / 2
          );
        }

        const slug = projectTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '');
        out.toBlob((blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${slug || 'facade'}-elevation-floorplan-${renderMode}.png`;
          a.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 5000);
        }, 'image/png');
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      className="print-root fixed inset-0 z-50 flex flex-col bg-slate-900/60 backdrop-blur-[2px] p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="4-Side Elevation & Floor Plan Presentation Sheet"
      onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <style>{`
        .fs-sheet-card [data-sheet-exclude="true"] { display: none !important; }
      `}</style>

      <div className="print-panel flex flex-col flex-1 min-h-0 max-w-6xl w-full mx-auto bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden">
        {/* Modal Toolbar */}
        <div className="no-print flex flex-wrap items-center gap-2 px-4 py-2.5 border-b border-slate-200 bg-slate-50/90">
          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md">
            <button
              type="button"
              onClick={() => setLayoutMode('four-side')}
              className={`h-7 px-2.5 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                layoutMode === 'four-side'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Grid2X2 className="w-3.5 h-3.5" aria-hidden="true" />
              4-Side Sheet
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('elevation-plan')}
              className={`h-7 px-2.5 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                layoutMode === 'elevation-plan'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutTemplate className="w-3.5 h-3.5" aria-hidden="true" />
              Elevation + Plan
            </button>
          </div>

          <div className="inline-flex items-center gap-0.5 p-0.5 bg-white border border-slate-200 rounded-md">
            {RENDER_FINISH_2D_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRenderMode(opt.id)}
                className={`h-7 px-2 rounded text-[11px] font-medium transition-colors ${
                  renderMode === opt.id
                    ? 'bg-[#2B2722] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {opt.shortLabel}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-0.5 p-0.5 bg-white border border-slate-200 rounded-md">
            <Sun className="w-3 h-3 text-slate-400 mx-1" aria-hidden="true" />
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
                onClick={() => setLightingMode(m.id)}
                className={`h-7 px-2 rounded text-[11px] font-medium transition-colors ${
                  lightingMode === m.id
                    ? 'bg-amber-100 text-amber-950'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowScene((v) => !v)}
            aria-pressed={showScene}
            className={`h-8 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
              showScene
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-white border-slate-200 text-slate-600'
            }`}
          >
            <Trees className="w-3.5 h-3.5" aria-hidden="true" />
            Scene
          </button>

          <button
            type="button"
            onClick={() => setShowDimensions((v) => !v)}
            aria-pressed={showDimensions}
            className={`h-8 px-2.5 rounded-md border text-[11px] font-medium transition-colors ${
              showDimensions
                ? 'bg-blue-50 border-blue-200 text-blue-900'
                : 'bg-white border-slate-200 text-slate-600'
            }`}
          >
            {showDimensions ? 'Dims: On' : 'Clean View'}
          </button>

          <div className="ml-auto flex items-center gap-1.5">
            {layoutMode === 'elevation-plan' && (
              <>
                <input
                  ref={planInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePlanFileChange}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => planInputRef.current?.click()}
                  className="h-8 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5"
                >
                  <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                  {floorPlanImg ? 'Change Plan' : 'Upload Floor Plan'}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => void handleExportPng()}
              disabled={exporting}
              className="h-8 px-3 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              {exporting ? 'Exporting…' : 'Export High-Res PNG'}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="h-8 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              Print
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close presentation sheet"
              className="w-8 h-8 rounded-md border border-slate-200 bg-white hover:bg-slate-100 inline-flex items-center justify-center text-slate-600"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Sheet Preview Body */}
        <div className="print-scroll flex-1 min-h-0 overflow-auto bg-[#F4F5F7] p-4 sm:p-6">
          {layoutMode === 'four-side' ? (
            <div id="four-side-sheet" className="print-sheet max-w-5xl mx-auto bg-white border border-slate-200 rounded-lg shadow-sm p-6 sm:p-8">
              <div className="flex items-baseline justify-between border-b border-slate-200 pb-3 mb-6">
                <h2 className="text-base sm:text-lg font-bold tracking-wide text-slate-900 uppercase">
                  {projectTitle}
                </h2>
                <span className="font-mono text-xs text-slate-500">
                  {modelsBySide.front.buildingCode} · Front{' '}
                  {formatFeetToFeetInches(sideWidthsFeet.front)} × Depth{' '}
                  {formatFeetToFeetInches(sideWidthsFeet.left)}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {FOUR_SIDES.map((item) => (
                  <div key={item.id} className="flex flex-col items-center gap-2">
                    <div
                      ref={(node) => {
                        cardHostRefs.current[item.id] = node;
                      }}
                      className="fs-sheet-card w-full aspect-[540/380] border border-slate-200 rounded overflow-hidden bg-white"
                    >
                      <ElevationCanvas
                        side={item.id}
                        model={modelsBySide[item.id]}
                        parapetStyle={parapetStyle}
                        parapetColors={parapetColors}
                        elements={elementsBySide[item.id]}
                        floorColors={floorColors}
                        floorFinishes={floorFinishes}
                        floorMaterials={floorMaterials}
                        selectedId={null}
                        snapEnabled={false}
                        dropPreview={null}
                        fixedSize={{ width: CARD_W, height: CARD_H }}
                        fixedPxPerInch={sharedPxPerInch}
                        renderFinish2D={renderMode}
                        showSceneOverride={showScene}
                        sunSettings={sunSettings}
                        hiddenLayers={showDimensions ? [] : ['text']}
                        projectTitle={projectTitle}
                        customCallouts={(customCallouts ?? []).filter((c) => c.side === item.id)}
                        gridLinesInches={gridLinesInches?.[item.id]}
                        onSelectElement={noop}
                        onSelectFloor={noop}
                        onUpdateElement={noop}
                      />
                    </div>
                    <span className="text-xs font-bold tracking-widest text-slate-800 uppercase">
                      {item.title}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div id="four-side-sheet" className="print-sheet max-w-3xl mx-auto bg-white border border-slate-200 rounded-lg shadow-sm p-6 space-y-5">
              <div
                ref={(node) => {
                  cardHostRefs.current['front-plan'] = node;
                }}
                className="fs-sheet-card w-full aspect-[640/420] border border-slate-200 rounded overflow-hidden bg-white"
              >
                <ElevationCanvas
                  side="front"
                  model={modelsBySide.front}
                  parapetStyle={parapetStyle}
                        parapetColors={parapetColors}
                  elements={elementsBySide.front}
                  floorColors={floorColors}
                  floorFinishes={floorFinishes}
                  floorMaterials={floorMaterials}
                  selectedId={null}
                  snapEnabled={false}
                  dropPreview={null}
                  fixedSize={{ width: 640, height: 420 }}
                  renderFinish2D={renderMode}
                  showSceneOverride={showScene}
                  sunSettings={sunSettings}
                  hiddenLayers={showDimensions ? [] : ['text']}
                  projectTitle={projectTitle}
                  customCallouts={(customCallouts ?? []).filter((c) => c.side === 'front')}
                  gridLinesInches={gridLinesInches?.front}
                  onSelectElement={noop}
                  onSelectFloor={noop}
                  onUpdateElement={noop}
                />
              </div>

              <div className="text-center text-xs font-bold tracking-widest text-slate-800 uppercase">
                {projectTitle} — Front Elevation &amp; Floor Plan
              </div>

              <div className="w-full min-h-[340px] border-2 border-dashed border-slate-300 rounded-lg bg-slate-50 flex flex-col items-center justify-center p-4 overflow-hidden">
                {floorPlanImg ? (
                  <img
                    src={floorPlanImg.url}
                    alt={floorPlanImg.name}
                    className="max-h-[480px] w-auto object-contain"
                  />
                ) : (
                  <div className="text-center space-y-2">
                    <p className="text-sm font-medium text-slate-700">
                      Attach your 2D Floor Plan image to place directly below the elevation
                    </p>
                    <p className="text-xs text-slate-500">
                      Supports PNG, JPG, or exported AutoCAD plan snapshots
                    </p>
                    <button
                      type="button"
                      onClick={() => planInputRef.current?.click()}
                      className="mt-2 h-8 px-3 rounded-md bg-slate-900 text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-800"
                    >
                      <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                      Choose Floor Plan Image
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
