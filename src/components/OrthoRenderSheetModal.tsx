import React, { useEffect, useRef, useState } from 'react';
import type { ParapetColors } from '../lib/parapetDesigns';
import { Camera, Download, X } from 'lucide-react';
import type { ElevationModel, ParapetStyle, WallFinish } from '../lib/elevation';
import type { FacadeElement, FacadeSide } from '../lib/elements';
import type { FloorMaterialAssignment } from '../lib/materialLibrary';
import {
  ArchAoMode,
  readStoredAoMode,
  readStoredHdriEnabled,
  storeAoMode,
  storeHdriEnabled,
} from '../lib/archRenderPrefs';
import {
  formatEdgeQaSummary,
  runEdgeProjectionQa,
  type EdgeQaReport,
} from '../lib/elementSchema';

const ThreeDPreview = React.lazy(() =>
  import('./ThreeDPreview').then((m) => ({ default: m.ThreeDPreview }))
);

export type SheetRenderMode = 'photoreal' | 'clay' | 'pathtraced';
export type SheetCamera = 'ortho' | 'hero';

interface Props {
  open: boolean;
  model: ElevationModel;
  elements: readonly FacadeElement[];
  initialSide: FacadeSide;
  cornerSide: 'left' | 'right';
  sideWidthsFeet: Record<FacadeSide, number>;
  floorColors: Record<number, string>;
  floorFinishes?: Record<number, WallFinish>;
  floorMaterials?: Record<number, FloorMaterialAssignment>;
  parapetStyle?: ParapetStyle;
  parapetColors?: ParapetColors;
  projectName?: string;
  onClose: () => void;
}

const SIDES: { id: FacadeSide; label: string }[] = [
  { id: 'front', label: 'Front' },
  { id: 'rear', label: 'Rear' },
  { id: 'right', label: 'Right' },
  { id: 'left', label: 'Left' },
];

/**
 * Ortho Render Sheet — the fundamental jump past flat SVG: the SAME real
 * element geometry rendered by Three.js (PBR materials, PMREM environment,
 * PCFSoft shadow maps, sun + sky/ground bounce, sky dome, ground, foliage
 * billboards) through a true orthographic elevation camera, or a low-
 * distortion hero corner. Photoreal = full materials; Clay = studio clay
 * with ink edges; Path Traced (Stage 4) = progressive three-gpu-pathtracer
 * over the same Photoreal scene (merged de-instanced clone, true ortho +
 * hero, PNG after 16 samples, cancel, phone raster fallback). SVG editor
 * modes are untouched.
 */
export function OrthoRenderSheetModal({
  open, model, elements, initialSide, cornerSide, sideWidthsFeet,
  floorColors, floorFinishes, floorMaterials, parapetStyle, parapetColors, projectName, onClose,
}: Props) {
  const [mode, setMode] = useState<SheetRenderMode>('photoreal');
  // Stage 2 N8AO depth: default ON Photoreal, OFF Clay (clay keeps its
  // flat SketchUp-sheet read); switching mode resets to that default,
  // the toggle then overrides until the next mode switch.
  const [aoEnabled, setAoEnabled] = useState(true);
  // Stage 9: AO engine (N8AO default / GTAO) + HDRI sky environment,
  // shared persisted preference with the 3D preview Look menu.
  const [aoMode, setAoMode] = useState<ArchAoMode>(() => readStoredAoMode());
  const [hdriEnabled, setHdriEnabled] = useState<boolean>(() =>
    readStoredHdriEnabled()
  );
  const changeMode = (next: SheetRenderMode) => {
    setMode(next);
    // Path Traced does its own global illumination — AO stays off there.
    setAoEnabled(next === 'photoreal');
  };
  // The modal stays mounted while closed, so re-read the shared Stage 9
  // preference each time it opens (preview Look menu may have changed it).
  useEffect(() => {
    if (!open) return;
    setAoMode(readStoredAoMode());
    setHdriEnabled(readStoredHdriEnabled());
  }, [open]);
  const [camera, setCamera] = useState<SheetCamera>('ortho');
  const [side, setSide] = useState<FacadeSide>(initialSide);
  const stageRef = useRef<HTMLDivElement>(null);
  const [edgeQa, setEdgeQa] = useState<EdgeQaReport | null>(null);
  // Edge-projection QA (Stage 1): EdgesGeometry silhouette/crease edges of
  // each element's parametric proxy, ortho-projected and diffed vs its 2D
  // bounds. Runs on the visible side only; result is a small footer chip.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    runEdgeProjectionQa(elements, {
      side,
      plotWidthInches: sideWidthsFeet[side] * 12,
      model,
    })
      .then((report) => {
        if (!cancelled) setEdgeQa(report);
      })
      .catch(() => {
        if (!cancelled) setEdgeQa(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, elements, side, sideWidthsFeet, model]);
  if (!open) return null;

  const downloadPng = () => {
    const canvas = stageRef.current?.querySelector('canvas');
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(projectName || 'facade').trim().replace(/\s+/g, '-').toLowerCase()}-${side}-${mode}-${camera}.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    }, 'image/png');
  };

  const seg = (active: boolean) =>
    `h-8 px-3 rounded-md text-xs font-semibold transition-colors ${active ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'}`;

  return (
    <div className="fixed inset-0 z-[90] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4" role="dialog" aria-modal="true" aria-label="Ortho Render Sheet">
      <div id="ortho-render-sheet" className="w-full max-w-6xl h-[94vh] bg-white rounded-xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 border-b border-slate-200">
          <div className="flex items-center gap-2 mr-1">
            <Camera className="w-4 h-4 text-[#1D4ED8]" />
            <div>
              <div className="text-sm font-bold text-slate-900 leading-tight">Render Sheet · Real 3D</div>
              <div className="text-[11px] text-slate-500 leading-tight">Three.js geometry · PBR · soft shadows · bounce light · path tracing</div>
            </div>
          </div>
          <div className="flex gap-1" role="group" aria-label="Render mode">
            <button type="button" className={seg(mode === 'photoreal')} onClick={() => changeMode('photoreal')}>Photoreal</button>
            <button type="button" className={seg(mode === 'clay')} onClick={() => changeMode('clay')}>Clay</button>
            <button
              type="button"
              className={seg(mode === 'pathtraced')}
              onClick={() => changeMode('pathtraced')}
              title="Progressive path tracing (free, on-device): real bounced light, PNG after 16 samples, cancel any time. Phones get a Draft/raster choice first."
            >
              Path Traced
            </button>
          </div>
          {mode !== 'pathtraced' && (
          <div className="flex gap-1" role="group" aria-label="AO depth">
            <button
              type="button"
              aria-pressed={aoEnabled}
              aria-label="Toggle AO depth (ambient occlusion)"
              title="AO contact shading in recesses, soffits and reveals — N8AO or GTAO, radius 1.2 ft, SMAA output"
              className={seg(aoEnabled)}
              onClick={() => setAoEnabled((v) => !v)}
            >
              AO {aoEnabled ? 'On' : 'Off'}
            </button>
            {aoEnabled && (
              <>
                <button
                  type="button"
                  aria-pressed={aoMode === 'n8ao'}
                  aria-label="AO engine N8AO"
                  title="N8AO: smooth contact shading with temporal accumulation (default)"
                  className={seg(aoMode === 'n8ao')}
                  onClick={() => { setAoMode('n8ao'); storeAoMode('n8ao'); }}
                >
                  N8AO
                </button>
                <button
                  type="button"
                  aria-pressed={aoMode === 'gtao'}
                  aria-label="AO engine GTAO"
                  title="GTAO: ground-truth horizon AO (1.2 ft radius), cleaner recess silhouettes"
                  className={seg(aoMode === 'gtao')}
                  onClick={() => { setAoMode('gtao'); storeAoMode('gtao'); }}
                >
                  GTAO
                </button>
              </>
            )}
            <button
              type="button"
              aria-pressed={hdriEnabled}
              aria-label="Toggle HDRI sky reflections"
              title="HDRI sky: own procedural sky environment reflected in glass and metal. Background unchanged."
              className={seg(hdriEnabled)}
              onClick={() =>
                setHdriEnabled((v) => {
                  storeHdriEnabled(!v);
                  return !v;
                })
              }
            >
              HDRI {hdriEnabled ? 'On' : 'Off'}
            </button>
          </div>
          )}
          <div className="flex gap-1" role="group" aria-label="Camera">
            <button type="button" className={seg(camera === 'ortho')} onClick={() => setCamera('ortho')}>Ortho Elevation</button>
            <button type="button" className={seg(camera === 'hero')} onClick={() => setCamera('hero')}>Hero 3/4</button>
          </div>
          <div className="flex gap-1" role="group" aria-label="Side">
            {SIDES.map((s) => (
              <button key={s.id} type="button" className={seg(side === s.id)} onClick={() => setSide(s.id)}>{s.label}</button>
            ))}
          </div>
          <div className="ml-auto flex gap-1.5">
            {mode !== 'pathtraced' && (
            <button type="button" onClick={downloadPng} className="h-8 px-3 rounded-md bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#1E40AF]">
              <Download className="w-3.5 h-3.5" /> PNG
            </button>
            )}
            <button type="button" onClick={onClose} aria-label="Close render sheet" className="h-8 w-8 rounded-md border border-slate-200 inline-flex items-center justify-center text-slate-600 hover:bg-slate-100">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div ref={stageRef} className="relative flex-1 min-h-0 bg-[#CFE0EE]" data-testid="ortho-render-stage">
          <React.Suspense fallback={<div className="absolute inset-0 flex items-center justify-center text-sm text-slate-600">Loading real 3D render…</div>}>
            <ThreeDPreview
              key={`${mode}-${side}`}
              model={model}
              elements={elements}
              activeSide={side}
              cornerSide={side === 'left' || side === 'right' ? side : cornerSide}
              sideWidthsFeet={sideWidthsFeet}
              floorColors={floorColors}
              floorFinishes={floorFinishes}
              floorMaterials={floorMaterials}
              parapetStyle={parapetStyle}
                        parapetColors={parapetColors}
              onClose={onClose}
              embedded
              sheetRenderMode={mode}
              sheetCamera={camera}
              aoEnabled={aoEnabled}
              aoMode={aoMode}
              hdriEnabled={hdriEnabled}
              onSheetRasterFallback={() => changeMode('photoreal')}
              sheetFileBase={(projectName || 'facade').trim().replace(/\s+/g, '-').toLowerCase()}
            />
          </React.Suspense>
        </div>
        <div className="px-3 py-2 border-t border-slate-200 text-[11px] text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
          <span>{mode === 'photoreal' ? `Photoreal: PBR stone/teak/glass, ${hdriEnabled ? 'procedural HDRI sky reflections' : 'room environment'}, PCFSoft shadows, warm ground + cool sky bounce.` : mode === 'clay' ? 'Clay: matte clay, ink edges, crisp sun shadow — SketchUp sheet look.' : 'Path Traced: progressive on-device path tracing, real bounced light, same background — starts grainy, PNG unlocks after 16 samples, cancel any time.'}</span>
          {mode !== 'pathtraced' && (
            <span>{aoEnabled ? `AO depth on: ${aoMode === 'gtao' ? 'GTAO horizon' : 'N8AO'} contact shading (1.2 ft radius) + SMAA.` : 'AO depth off: direct render, no ambient occlusion.'}</span>
          )}
          <span>{camera === 'ortho' ? 'True orthographic elevation — no perspective distortion.' : 'Hero 3/4 — low-distortion corner like the reference renders.'}</span>
          <span>{mode === 'pathtraced' ? 'Switch Ortho/Hero or side above to re-trace that view · Raster (fast) returns to Photoreal.' : 'Drag to orbit in Hero · scroll to zoom.'}</span>
          {edgeQa && (
            <span
              data-testid="edge-qa-result"
              className={`ml-auto rounded px-1.5 py-0.5 font-semibold ${
                edgeQa.failed > 0
                  ? 'bg-red-50 text-red-700'
                  : edgeQa.warned > 0
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-emerald-50 text-emerald-700'
              }`}
              title={
                edgeQa.worst
                  ? `Worst: ${edgeQa.worst.label} (${edgeQa.worst.kind}) Δ ${edgeQa.worst.deltaInches.toFixed(2)}" · ${edgeQa.totalEdgeSegments} edge segments · parametric envelope vs 2D bounds, not pixel-exact`
                  : 'Parametric envelope vs 2D bounds'
              }
            >
              {formatEdgeQaSummary(edgeQa)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
