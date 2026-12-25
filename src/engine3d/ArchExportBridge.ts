import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import type { ElevationModel } from '../lib/elevation';
import {
  exportGroupToSketchUp,
  type SketchUpExportStats,
} from '../lib/exportSketchUp';
import { expandInstancedMeshes } from '../lib/archInstancing';
import {
  exportArchStudioPng,
  type ThreeStudioMode,
} from '../lib/archThreeStudioModes';
import {
  ArchStudioEngine,
  type CleanPbrRestoreToken,
} from './ArchStudioEngine';

// ---------------------------------------------------------------------------
// Constants & Types
// ---------------------------------------------------------------------------

/** Feet -> metres (glTF 2.0 specification & Twinmotion native import scale). */
const FT_TO_M = 0.3048;

export interface GlbExportStats {
  bytes: number;
  meshCount: number;
  materialCount: number;
  textureCount: number;
}

export interface RenderModeHandoffSession {
  content: THREE.Group;
  model: ElevationModel;
  liveCamera: THREE.PerspectiveCamera;
  liveOrthoCamera: THREE.OrthographicCamera;
  liveTarget: THREE.Vector3;
  extraObjects: THREE.Object3D[];
  skyColors: { top: string; mid: string; bot: string };
  sunPosition: THREE.Vector3;
  restoreToken: CleanPbrRestoreToken;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function isMobileExportDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    Math.min(window.innerWidth, window.innerHeight) < 700 ||
    window.matchMedia?.('(pointer: coarse)').matches === true
  );
}

// ---------------------------------------------------------------------------
// 1. Binary GLB Export (Twinmotion / Blender / Unreal)
// ---------------------------------------------------------------------------

export async function buildGlbFromGroup(
  group: THREE.Group
): Promise<{ blob: Blob; stats: GlbExportStats }> {
  const clone = group.clone(true);

  // Expand GPU InstancedMeshes back into individual meshes inside their named
  // parent element groups so Twinmotion preserves per-element selectability.
  expandInstancedMeshes(clone);

  const linesToRemove: THREE.Object3D[] = [];
  const fenestraExportMat = new THREE.MeshStandardMaterial({
    color: '#E8DCC4',
    roughness: 0.6,
    metalness: 0,
    side: THREE.DoubleSide,
  });

  clone.traverse((child) => {
    if ((child as THREE.Line).isLine) {
      linesToRemove.push(child);
      return;
    }
    const mesh = child as THREE.Mesh;
    if (
      mesh.isMesh &&
      !Array.isArray(mesh.material) &&
      (mesh.material as THREE.Material).userData?.__fenestra
    ) {
      mesh.material = fenestraExportMat;
    }
  });
  for (const line of linesToRemove) {
    line.parent?.remove(line);
  }

  const meshes = new Set<THREE.Mesh>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  clone.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshes.add(mesh);
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!m) continue;
      materials.add(m);
      const std = m as THREE.MeshStandardMaterial;
      if (std.map) textures.add(std.map);
    }
  });

  clone.scale.setScalar(FT_TO_M);
  clone.updateMatrixWorld(true);

  const exporter = new GLTFExporter();
  try {
    const result = await exporter.parseAsync(clone, { binary: true });
    const buffer = result as ArrayBuffer;
    return {
      blob: new Blob([buffer], { type: 'model/gltf-binary' }),
      stats: {
        bytes: buffer.byteLength,
        meshCount: meshes.size,
        materialCount: materials.size,
        textureCount: textures.size,
      },
    };
  } finally {
    fenestraExportMat.dispose();
  }
}

export async function exportEngineToGlb(
  engine: ArchStudioEngine,
  filename = 'facade-3d.glb'
): Promise<GlbExportStats> {
  const win = window as unknown as { __glbStatus?: string };
  win.__glbStatus = 'started';

  const restoreToken = engine.suspendLookForCleanPbr();
  engine.setExternalRenderPaused(true);

  try {
    await new Promise((r) => window.setTimeout(r, 30));
    const { blob, stats } = await buildGlbFromGroup(engine.content);
    win.__glbStatus = `done:${stats.meshCount} meshes,${stats.materialCount} materials,${stats.textureCount} textures,${stats.bytes} bytes`;
    triggerBlobDownload(blob, filename);
    return stats;
  } catch (err) {
    win.__glbStatus = `error:${err instanceof Error ? err.message : String(err)}`;
    throw err;
  } finally {
    engine.restoreLookAfterCleanPbr(restoreToken);
    engine.setExternalRenderPaused(false);
  }
}

// ---------------------------------------------------------------------------
// 2. SketchUp Free (.skp) Export
// ---------------------------------------------------------------------------

export async function exportEngineToSkp(
  engine: ArchStudioEngine,
  filename = 'facade-studio-pro.skp'
): Promise<SketchUpExportStats> {
  const win = window as unknown as { __skpStatus?: string };
  win.__skpStatus = 'started';

  const restoreToken = engine.suspendLookForCleanPbr();
  engine.setExternalRenderPaused(true);

  try {
    // Allow React busy state to paint before the synchronous VFF writer runs
    await new Promise((r) => window.setTimeout(r, 60));
    const title = filename.replace(/\.skp$/i, '').replace(/[-_]+/g, ' ');
    const { blob, stats } = await exportGroupToSketchUp(
      engine.content,
      title,
      (phase) => {
        win.__skpStatus = `phase:${phase}`;
      }
    );
    win.__skpStatus = `done:${stats.meshCount} meshes,${stats.faceCount} faces,${stats.groupCount} groups,${stats.materialCount} materials,${stats.textureCount} textures,${stats.bytes} bytes,boundsFt=${stats.boundsFt
      .map((n) => n.toFixed(2))
      .join('x')}`;
    triggerBlobDownload(blob, filename);
    return stats;
  } catch (err) {
    win.__skpStatus = `error:${err instanceof Error ? err.message : String(err)}`;
    throw err;
  } finally {
    engine.restoreLookAfterCleanPbr(restoreToken);
    engine.setExternalRenderPaused(false);
    engine.markShadowsDirty();
  }
}

// ---------------------------------------------------------------------------
// 3. 4K / High-Resolution PNG Snapshot & Studio PNG Export
// ---------------------------------------------------------------------------

export async function exportEngineHighResPng(
  engine: ArchStudioEngine,
  filename = 'facade-3d-4k.png',
  requestedWidth = 3840,
  requestedHeight = 2160
): Promise<void> {
  // Guard mobile GPUs from WebGL OOM crashes at full 4K while preserving 4K on desktop
  const mobile = isMobileExportDevice();
  const maxDim = mobile ? 2048 : 3840;
  const scale = Math.min(1, maxDim / Math.max(requestedWidth, requestedHeight));
  const targetW = Math.max(640, Math.round(requestedWidth * scale));
  const targetH = Math.max(360, Math.round(requestedHeight * scale));

  const renderer = engine.renderer;
  const camera = engine.getActiveCamera();
  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);
  const prevPr = renderer.getPixelRatio();

  engine.setExternalRenderPaused(true);

  try {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    renderer.setPixelRatio(1);
    engine.setRenderResolutionOverride(targetW, targetH);

    if (camera instanceof THREE.OrthographicCamera) {
      const halfHeight = (camera.top - camera.bottom) / 2;
      const halfWidth = halfHeight * (targetW / targetH);
      camera.left = -halfWidth;
      camera.right = halfWidth;
      camera.updateProjectionMatrix();
    } else {
      camera.aspect = targetW / targetH;
      if (camera.view && camera.view.enabled) {
        const yFrac = camera.view.offsetY / Math.max(1, camera.view.fullHeight);
        camera.setViewOffset(targetW, targetH, 0, Math.round(targetH * yFrac), targetW, targetH);
      }
      camera.updateProjectionMatrix();
    }

    engine.renderImmediate();

    const blob = await new Promise<Blob | null>((resolve) =>
      renderer.domElement.toBlob(resolve, 'image/png')
    );
    if (blob) {
      triggerBlobDownload(blob, filename);
    }
  } finally {
    renderer.setPixelRatio(prevPr);
    engine.setRenderResolutionOverride(null, null);
    engine.resize();
    engine.renderImmediate();
    engine.setExternalRenderPaused(false);
  }
}

export function exportEngineStudioPng(
  engine: ArchStudioEngine,
  mode: ThreeStudioMode,
  fileBase: string
): void {
  exportArchStudioPng({
    webglCanvas: engine.renderer.domElement,
    mode,
    fileBase,
    renderNow: () => engine.renderImmediate(),
    includeTitleBlock: mode === 'hand-rendered-3d',
  });
}

// ---------------------------------------------------------------------------
// 4. RenderMode Path-Tracer Handoff (Preview & Ortho Render Sheet Variants)
// ---------------------------------------------------------------------------

export function beginRenderModeHandoff(
  engine: ArchStudioEngine,
  opts?: { variant?: 'preview' | 'sheet' }
): RenderModeHandoffSession | null {
  const input = engine.getSceneInput();
  if (!input) return null;

  const variant = opts?.variant ?? 'preview';
  const { W, H, D } = engine.getSceneDims();

  // In preview mode, if the user clicked Render from flat Ortho, aim the
  // perspective camera straight at the front facade so path tracing begins
  // from a clean perspective framing matching the elevation.
  if (variant === 'preview' && engine.getCameraPreset() === 'ortho') {
    const dist = Math.max(45, (H / 2 / Math.tan(THREE.MathUtils.degToRad(21))) * 1.18);
    engine.perspectiveCamera.position.set(W / 2, H / 2, D + dist);
    engine.perspectiveCamera.lookAt(engine.controls.target);
    engine.perspectiveCamera.updateMatrixWorld(true);
  }

  const restoreToken = engine.suspendLookForCleanPbr();
  engine.setExternalRenderPaused(true);

  return {
    content: engine.content,
    model: input.model,
    liveCamera: engine.perspectiveCamera,
    liveOrthoCamera: engine.orthoCamera,
    liveTarget: engine.controls.target.clone(),
    extraObjects: variant === 'sheet' ? engine.getSheetExtraObjects() : [],
    skyColors: engine.getSkyColors(),
    sunPosition: engine.getSunPosition(),
    restoreToken,
  };
}

export function endRenderModeHandoff(
  engine: ArchStudioEngine,
  session: RenderModeHandoffSession | null
): void {
  if (!session) {
    engine.setExternalRenderPaused(false);
    return;
  }
  engine.restoreLookAfterCleanPbr(session.restoreToken);
  engine.setExternalRenderPaused(false);
  engine.requestRender(6);
}