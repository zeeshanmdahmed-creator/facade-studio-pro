import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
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
import { useModalA11y } from './modalA11y';

const ThreeDPreview = React.lazy(() =>
  import('./ThreeDPreview').then((m) => ({ default: m.ThreeDPreview }))
);

export type SheetRenderMode = 'photoreal' | 'clay' | 'pathtraced' | 'sketchup-25d';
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
 * soft shadow maps, sun + sky/ground bounce, sky dome, ground, foliage
 * billboards) through a true orthographic elevation camera, or a low-
 * distortion hero corner. 
 * 
 * Wave 4 Upgrade: Added `sketchup-25d` mode. Uses a modal-scoped WebGLRenderer interceptor
 * to inject a 13° low-FOV architectural perspective camera and crisp vector 
 * EdgesGeometry overlays without modifying the underlying ThreeDPreview component.
 */
export function OrthoRenderSheetModal({
  open, model, elements, initialSide, cornerSide, sideWidthsFeet,
  floorColors, floorFinishes, floorMaterials, parapetStyle, parapetColors, projectName, onClose,
}: Props) {
  const [mode, setMode] = useState<SheetRenderMode>('photoreal');
  const [aoEnabled, setAoEnabled] = useState(true);
  const [aoMode, setAoMode] = useState<ArchAoMode>(() => readStoredAoMode());
  const [hdriEnabled, setHdriEnabled] = useState<boolean>(() => readStoredHdriEnabled());
  
  const changeMode = (next: SheetRenderMode) => {
    setMode(next);
    setAoEnabled(next === 'photoreal' || next === 'sketchup-25d');
  };

  const [camera, setCamera] = useState<SheetCamera>('ortho');
  const [side, setSide] = useState<FacadeSide>(initialSide);
  const stageRef = useRef<HTMLDivElement>(null);
  const dialogRef = useModalA11y(open, onClose);

  // Sync on the open transition only (C4/B5): reopening always starts on
  // the side the user is designing, in Photoreal ortho — never a stale
  // side/mode left over from the previous session of this modal.
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setSide(initialSide);
      setMode('photoreal');
      setAoEnabled(true);
      setCamera('ortho');
      setAoMode(readStoredAoMode());
      setHdriEnabled(readStoredHdriEnabled());
    }
    wasOpenRef.current = open;
  }, [open, initialSide]);

  // SketchUp 2.5D (Wave 4, hardened): renderer-scoped interceptor.
  // Only the modal's own canvas is affected (checked via domElement), so
  // Studio 3D / exports behind the modal are never mutated. Background and
  // ground colours are NOT changed. Instanced meshes are skipped for edges
  // (per-instance LineSegments would explode draw calls on iPad/phone).
  const renderStateRef = useRef({ mode, camera, side });
  useEffect(() => {
    renderStateRef.current = { mode, camera, side };
  }, [mode, camera, side]);

  useEffect(() => {
    if (!open) return;
    const originalRender = THREE.WebGLRenderer.prototype.render;
    const seenScenes = new Set<THREE.Scene>();
    const edgeMats = new Map<string, THREE.LineBasicMaterial>();
    const edgeMat = (color: string, opacity: number) => {
      const k = color + opacity;
      if (!edgeMats.has(k)) edgeMats.set(k, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: true }));
      return edgeMats.get(k)!;
    };
    // C8: cache what was applied per scene. The scene graph is only
    // traversed when the mode or a cheap shallow fingerprint of the
    // scene's top-level children changes — not on every frame. Tracked
    // edge objects/parents are disposed even if their mesh was removed
    // from the scene in the meantime.
    interface AppliedEdges {
      fingerprint: string;
      edges: Set<THREE.LineSegments>;
      parents: Set<THREE.Object3D>;
    }
    const applied = new WeakMap<THREE.Scene, AppliedEdges>();
    const fingerprint = (scene: THREE.Scene) =>
      scene.children
        .map((c) => `${c.uuid}:${c.children.filter((k) => !k.userData.__isEdge).length}`)
        .join('|');
    const disposeTracked = (scene: THREE.Scene) => {
      const rec = applied.get(scene);
      if (rec) {
        rec.edges.forEach((e) => { e.removeFromParent(); e.geometry.dispose(); });
        rec.parents.forEach((parent) => { parent.userData.__hasEdges = false; });
        applied.delete(scene);
      }
      if (scene.userData.__overrideCam) delete scene.userData.__overrideCam;
    };
    const applyEdges = (scene: THREE.Scene) => {
      const rec: AppliedEdges = { fingerprint: fingerprint(scene), edges: new Set(), parents: new Set() };
      let added = 0;
      scene.traverse((obj: any) => {
        if (added > 900) return;
        if (!obj.isMesh || obj.isInstancedMesh || obj.userData.__hasEdges || obj.userData.__isEdge) return;
        if (obj.name === 'GroundPlane' || obj.name.includes('Backdrop') || obj.name.includes('Sky')) return;
        const pos = obj.geometry?.attributes?.position;
        if (!pos || pos.count > 60000) return;
        const isFoliage = /Plant|Leaf|Tree|Shrub|Bougainvillea|Frond/.test(obj.name);
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(obj.geometry, isFoliage ? 42 : 24),
          edgeMat(isFoliage ? '#2A3327' : '#1B1F26', isFoliage ? 0.45 : 0.88)
        );
        edges.userData.__isEdge = true;
        edges.raycast = () => {};
        obj.add(edges);
        obj.userData.__hasEdges = true;
        rec.edges.add(edges);
        rec.parents.add(obj);
        added++;
      });
      applied.set(scene, rec);
    };
    THREE.WebGLRenderer.prototype.render = function (scene: THREE.Scene, cam: THREE.Camera) {
      const inModal = !!(this.domElement as HTMLElement)?.closest?.('#ortho-render-sheet');
      if (!inModal) { originalRender.call(this, scene, cam); return; }
      seenScenes.add(scene);
      const { mode: m, camera: camState } = renderStateRef.current;
      let renderCam: THREE.Camera = cam;
      if (m === 'sketchup-25d') {
        const rec = applied.get(scene);
        if (!rec || rec.fingerprint !== fingerprint(scene)) {
          if (rec) disposeTracked(scene);
          applyEdges(scene);
        }
        if (camState === 'ortho' && (cam as THREE.OrthographicCamera).isOrthographicCamera) {
          const oCam = cam as THREE.OrthographicCamera;
          if (!scene.userData.__overrideCam) scene.userData.__overrideCam = new THREE.PerspectiveCamera(13, 1, 0.1, 3000);
          const pCam = scene.userData.__overrideCam as THREE.PerspectiveCamera;
          const halfH = Math.abs(oCam.top - oCam.bottom) / 2 / (oCam.zoom || 1);
          pCam.aspect = Math.abs(oCam.right - oCam.left) / Math.max(0.001, Math.abs(oCam.top - oCam.bottom));
          pCam.updateProjectionMatrix();
          const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(oCam.quaternion).normalize();
          const target = oCam.position.clone().addScaledVector(dir, 14);
          const dist = halfH / Math.tan(THREE.MathUtils.degToRad(13 / 2));
          pCam.position.copy(target).addScaledVector(dir, -dist);
          pCam.lookAt(target);
          renderCam = pCam;
        } else if (scene.userData.__overrideCam) {
          delete scene.userData.__overrideCam;
        }
      } else if (applied.has(scene) || scene.userData.__overrideCam) {
        disposeTracked(scene);
      }
      originalRender.call(this, scene, renderCam);
    };
    return () => {
      THREE.WebGLRenderer.prototype.render = originalRender;
      seenScenes.forEach(disposeTracked);
      edgeMats.forEach((m) => m.dispose());
    };
  }, [open]);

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
    <div ref={dialogRef} className="fixed inset-0 z-[90] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4" role="dialog" aria-modal="true" aria-label="Ortho Render Sheet" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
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
            <button type="button" className={seg(mode === 'sketchup-25d')} onClick={() => changeMode('sketchup-25d')}>SketchUp 2.5D</button>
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
              sheetRenderMode={mode === 'sketchup-25d' ? 'photoreal' : mode}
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
          <span>{mode === 'photoreal' ? `Photoreal: PBR stone/teak/glass, ${hdriEnabled ? 'procedural HDRI sky reflections' : 'room environment'}, soft sun shadows, warm ground + cool sky bounce.` : mode === 'sketchup-25d' ? 'SketchUp 2.5D: 13° low-FOV architectural perspective, crisp vector edges, warm materials.' : mode === 'clay' ? 'Clay: matte clay, ink edges, crisp sun shadow — SketchUp sheet look.' : 'Path Traced: progressive on-device path tracing, real bounced light, same background — starts grainy, PNG unlocks after 16 samples, cancel any time.'}</span>
          {mode !== 'pathtraced' && (
            <span>{aoEnabled ? `AO depth on: ${aoMode === 'gtao' ? 'GTAO horizon' : 'N8AO'} contact shading (1.2 ft radius) + SMAA.` : 'AO depth off: direct render, no ambient occlusion.'}</span>
          )}
          <span>{mode === 'sketchup-25d' && camera === 'ortho' ? 'SketchUp 2.5D uses a 13° low-FOV perspective — near-orthographic, with slight depth.' : camera === 'ortho' ? 'True orthographic elevation — no perspective distortion.' : 'Hero 3/4 — low-distortion corner like the reference renders.'}</span>
          <span>{mode === 'pathtraced' ? 'Switch Ortho/Hero or side above to re-trace that view · Raster (fast) returns to Photoreal.' : 'Drag to orbit in Hero · scroll to zoom.'}</span>
        </div>
      </div>
    </div>
  );
}
