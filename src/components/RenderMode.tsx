import { AlertTriangle, Download, Play, Sparkles, Square, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { ElevationModel } from '../lib/elevation';
import {
  expandInstancedMeshes,
  mergeMeshesByMaterial,
  type PathTracerMergeStats,
} from '../lib/archInstancing';

/**
 * Twinmotion-style "Render" mode — a still-image path tracer for the 3D
 * facade, with PNG export.
 *
 * Engine: `three-gpu-pathtracer` (MIT, npm-bundled, no CDN — the app stays
 * offline-capable), pinned to 0.0.28 + three-mesh-bvh 0.9.18, the newest
 * pair that compiles against three 0.187. Two backends behind one panel:
 *  - WebGPU (`WebGPUPathTracer`) when the browser has WebGPU — fastest,
 *    and the library's current tracer.
 *  - WebGL2 (`WebGLPathTracer`, deprecated upstream but still shipped in
 *    0.0.28) when there is no WebGPU — real path tracing, slower, and the
 *    only backend a headless / software-GL browser can run.
 *  - If neither GPU path works, the panel says so plainly and offers the
 *    existing raster 4K PNG instead — never a blank screen.
 *
 * The render runs on a CLONE of the live 3D scene (same building, setting,
 * elements, colours), so the design state is never touched. Glass becomes
 * an opaque light-blue pane in the clone only — plain, no mirror
 * reflections, per Zeeshan's rule (see-through and transmissive glass were
 * both tried and read almost black against the unlit rooms). The
 * sky/environment is a procedural equirect gradient with a sun disc
 * generated in code — no licensed HDRI files, nothing downloaded.
 *
 * Zeeshan's laptop: Samsung Galaxy Book4 Pro 360, 16 GB RAM, Intel Arc
 * integrated graphics (no discrete GPU). Quality presets are tuned for it:
 * Quick is the safe default; 4K at 512 samples will take minutes on
 * integrated graphics and says so in the panel.
 */

// ---------------------------------------------------------------------------
// Presets
// ---------------------------------------------------------------------------

const QUALITY_PRESETS = {
  // Render Sheet presets (Stage 4): 8:5 to match the sheet stage.
  draft: {
    label: 'Draft',
    width: 800,
    height: 500,
    samples: 16,
    bounces: 5,
    hint: 'Phone-safe preview · PNG unlocks at 16 samples',
  },
  standard: {
    label: 'Standard',
    width: 1600,
    height: 1000,
    samples: 128,
    bounces: 6,
    hint: 'Clean sheet still · download from 16 samples while it refines',
  },
  sheetHigh: {
    label: 'High',
    width: 2400,
    height: 1500,
    samples: 256,
    bounces: 8,
    hint: 'Print sheet · slowest, minutes on integrated graphics',
  },
  quick: {
    label: 'Quick',
    width: 1920,
    height: 1080,
    samples: 64,
    bounces: 6,
    hint: 'Preview quality · ~1 min on Intel Arc',
  },
  high: {
    label: 'High',
    width: 2560,
    height: 1440,
    samples: 256,
    bounces: 8,
    hint: 'Clean still · a few minutes on Intel Arc',
  },
  ultra: {
    label: '4K',
    width: 3840,
    height: 2160,
    samples: 512,
    bounces: 8,
    hint: 'Print quality · slowest, minutes on Intel Arc',
  },
} as const;
type QualityId = keyof typeof QUALITY_PRESETS;
const SHEET_QUALITY_IDS: QualityId[] = ['draft', 'standard', 'sheetHigh'];
const PREVIEW_QUALITY_IDS: QualityId[] = ['quick', 'high', 'ultra'];
/** Sheet PNG export unlocks after this many progressive samples. */
const SHEET_MIN_EXPORT_SAMPLES = 16;

const RENDER_CAMERA_PRESETS = {
  corner: { label: 'Corner', azimuth: -30, elevation: 5, distMul: 1.24 },
  front: { label: 'Front', azimuth: 0, elevation: 3, distMul: 1.2 },
  aerial: { label: 'Aerial', azimuth: -35, elevation: 44, distMul: 1.32 },
  current: { label: 'Current view', azimuth: 0, elevation: 0, distMul: 1 },
} as const;
type RenderCameraId = keyof typeof RENDER_CAMERA_PRESETS;

const IN = 1 / 12; // inches -> feet

// ---------------------------------------------------------------------------
// Render scene: clone of the live content + procedural sky + sun
// ---------------------------------------------------------------------------

interface RenderSceneBuild {
  scene: THREE.Scene;
  /** Materials created fresh for the clone — dispose these on teardown. */
  ownedMaterials: THREE.Material[];
  /** Merged clone geometries — dispose these on teardown. */
  ownedGeometries: THREE.BufferGeometry[];
  ownedTextures: THREE.Texture[];
  mergeStats: PathTracerMergeStats;
  envTex: THREE.Texture;
}

export interface SheetSkyColors {
  top: string;
  mid: string;
  bot: string;
}

const LED_HEX_RE = /^(ffe9b0|ffe2b0|ffd9a0|ffc978)$/;

function convertGlassAndGlow(
  clone: THREE.Group,
  ownedMaterials: THREE.Material[]
): void {
  const paneCache = new Map<string, THREE.MeshPhysicalMaterial>();
  const sharedPane = (
    key: string,
    opts: THREE.MeshPhysicalMaterialParameters
  ): THREE.MeshPhysicalMaterial => {
    let pane = paneCache.get(key);
    if (!pane) {
      pane = new THREE.MeshPhysicalMaterial({
        transparent: false,
        metalness: 0.04,
        ...opts,
      });
      paneCache.set(key, pane);
      ownedMaterials.push(pane);
    }
    return pane;
  };

  let glowMat: THREE.MeshStandardMaterial | null = null;
  const getGlowMat = () => {
    if (!glowMat) {
      glowMat = new THREE.MeshStandardMaterial({
        color: '#2A2116',
        emissive: new THREE.Color('#FFDBA0'),
        emissiveIntensity: 3.0,
        roughness: 0.35,
        metalness: 0,
      });
      ownedMaterials.push(glowMat);
    }
    return glowMat;
  };

  clone.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const m = mesh.material as THREE.MeshStandardMaterial | null;
    if (!m || Array.isArray(mesh.material)) return;

    // Fenestra shader: deep low-E glass with subtle warm interior presence
    if ((m as THREE.Material).userData.__fenestra) {
      mesh.material = sharedPane('fenestra', {
        color: new THREE.Color('#5A6870'),
        emissive: new THREE.Color('#FFE0B2'),
        emissiveIntensity: 0.14,
        roughness: 0.08,
        clearcoat: 0.85,
        clearcoatRoughness: 0.06,
        reflectivity: 0.65,
      });
      return;
    }

    // Translucent glass -> architectural low-E (railings paler than windows)
    if (m.transparent && m.opacity < 1) {
      const isRailingGlass =
        /railing|sidepanel|returnglass|cheekglass|frontglass|curvedglass|balconyglass|terraceglass/i.test(
          mesh.name || ''
        );
      mesh.material = isRailingGlass
        ? sharedPane('railing', {
            color: new THREE.Color('#CBE0EC'),
            roughness: 0.06,
            clearcoat: 0.75,
            clearcoatRoughness: 0.06,
            reflectivity: 0.6,
          })
        : sharedPane('window', {
            color: new THREE.Color('#4F697D'),
            roughness: 0.07,
            clearcoat: 0.85,
            clearcoatRoughness: 0.06,
            reflectivity: 0.65,
          });
      return;
    }

    const isEmissiveLed =
      (m.emissive && m.emissiveIntensity > 0.2) ||
      (m.color && LED_HEX_RE.test(m.color.getHexString())) ||
      /downlight|sconceglow|voidlight|diyaglow|signglow/i.test(mesh.name || '');
    if (isEmissiveLed) {
      mesh.material = getGlowMat();
    }
  });
}

/**
 * Procedural sky: gradient zenith -> horizon -> ground haze, with a bright
 * sun disc in the direction of the scene sun. Generated in code via the
 * pathtracer's own ProceduralEquirectTexture — no HDRI file.
 */
async function makeSkyEnv(
  sunDir: THREE.Vector3,
  sky?: SheetSkyColors
): Promise<THREE.Texture> {
  const { GradientEquirectTexture } = await import('three-gpu-pathtracer');
  const tex = new GradientEquirectTexture(1024);
  // Sheet variant: the exact sky-dome colours of the raster sheet, so the
  // path-traced background matches the Photoreal background (unchanged).
  const zenith = new THREE.Color(sky?.top ?? '#3f7ec2').convertSRGBToLinear();
  const mid = new THREE.Color(sky?.mid ?? '#a9c9e9').convertSRGBToLinear();
  const horizon = new THREE.Color(sky?.bot ?? '#e9f1f7').convertSRGBToLinear();
  const ground = new THREE.Color('#8a8d7d').convertSRGBToLinear();
  const sunColor = new THREE.Color(4.5, 3.4, 1.8); // HDR sun disc
  const dir = new THREE.Vector3();
  const smoothstep = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  tex.generationCallback = (polar, _uv, _coord, color) => {
    dir.setFromSpherical(polar);
    const y = dir.y;
    if (sky) {
      // Raster sky-dome shader, verbatim stops: bot -> mid -> top.
      if (y > 0.12) color.copy(mid).lerp(zenith, smoothstep(0.12, 0.65, y));
      else color.copy(horizon).lerp(mid, smoothstep(-0.08, 0.12, y));
    } else if (y >= 0) {
      const t = Math.min(1, y * 1.6);
      color.copy(horizon).lerp(zenith, t * t);
      // Low sun haze near the horizon.
      color.lerp(mid, Math.max(0, 1 - y * 4) * 0.35);
    } else {
      color.copy(horizon).lerp(ground, Math.min(1, -y * 3));
    }
    // Sun disc + glow.
    const d = dir.dot(sunDir);
    if (d > 0.9994) {
      color.copy(sunColor);
    } else if (d > 0.99) {
      const g = Math.pow((d - 0.99) / 0.0094, 1.5);
      color.lerp(sunColor, g * 0.85);
    } else if (d > 0.9) {
      const g = Math.pow((d - 0.9) / 0.1, 6);
      color.r += sunColor.r * g * 0.12;
      color.g += sunColor.g * g * 0.12;
      color.b += sunColor.b * g * 0.12;
    }
  };
  tex.update();
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}


/** Remove subtrees the raster sheet hides (other sides, compound in
 *  ortho…) so the traced sheet shows exactly what Photoreal shows. */
function pruneInvisible(root: THREE.Object3D): void {
  const hidden: THREE.Object3D[] = [];
  root.traverse((child) => {
    if (child !== root && !child.visible) hidden.push(child);
  });
  for (const obj of hidden) obj.parent?.remove(obj);
}

/**
 * Convert sheet dressing the tracer cannot shade as-is, in the clone only:
 *  - MeshBasicMaterial (backdrop sky plane, road line, ground line) ->
 *    emissive standard material with the same colour/map (unlit read).
 *  - Vegetation Sprites -> alpha-tested planes facing the sheet camera
 *    (the tracer has no sprites; alphaTest cutout is supported).
 */
function convertSheetDressing(
  root: THREE.Group,
  ownedMaterials: THREE.Material[],
  ownedGeometries: THREE.BufferGeometry[],
  ownedTextures: THREE.Texture[],
  faceToward: THREE.Vector3 | null
): void {
  const sprites: THREE.Sprite[] = [];
  root.traverse((child) => {
    if ((child as THREE.Sprite).isSprite) sprites.push(child as THREE.Sprite);
  });
  for (const sprite of sprites) {
    const parent = sprite.parent;
    if (!parent) continue;
    const sm = sprite.material as THREE.SpriteMaterial;
    let map = sm.map;
    if (map && sprite.scale.x < 0) {
      map = map.clone();
      ownedTextures.push(map);
      map.wrapS = THREE.RepeatWrapping;
      map.repeat.x = -1;
      map.needsUpdate = true;
    }
    const mat = new THREE.MeshStandardMaterial({
      map: map ?? undefined,
      alphaTest: 0.08,
      roughness: 1,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    ownedMaterials.push(mat);
    const geo = new THREE.PlaneGeometry(
      Math.abs(sprite.scale.x),
      Math.abs(sprite.scale.y)
    );
    ownedGeometries.push(geo);
    const plane = new THREE.Mesh(geo, mat);
    plane.name = sprite.name || 'SheetVegetation';
    plane.position.copy(sprite.position);
    if (faceToward) {
      plane.rotation.y = Math.atan2(
        faceToward.x - sprite.position.x,
        faceToward.z - sprite.position.z
      );
    }
    parent.remove(sprite);
    parent.add(plane);
  }
  const basicCache = new Map<string, THREE.MeshStandardMaterial>();
  const backdropCache = new Map<string, THREE.MeshStandardMaterial>();
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const m = mesh.material as THREE.Material;
    if (!m || Array.isArray(mesh.material)) return;
    let inBackdrop = false;
    for (let n: THREE.Object3D | null = mesh; n; n = n.parent) {
      if (n.name === 'SheetBackdrop') inBackdrop = true;
    }
    if (
      inBackdrop &&
      (m as THREE.MeshStandardMaterial).isMeshStandardMaterial
    ) {
      const std = m as THREE.MeshStandardMaterial;
      let lifted = backdropCache.get(std.uuid);
      if (!lifted) {
        lifted = std.clone();
        lifted.emissive = std.color.clone();
        lifted.emissiveIntensity = 0.5;
        backdropCache.set(std.uuid, lifted);
        ownedMaterials.push(lifted);
      }
      mesh.material = lifted;
      return;
    }
    if (!(m as THREE.MeshBasicMaterial).isMeshBasicMaterial) return;
    const basic = m as THREE.MeshBasicMaterial;
    const key = `${basic.color.getHexString()}|${basic.map?.uuid ?? ''}`;
    let converted = basicCache.get(key);
    if (!converted) {
      converted = new THREE.MeshStandardMaterial({
        color: '#000000',
        emissive: basic.map
          ? new THREE.Color('#ffffff')
          : basic.color.clone(),
        ...(basic.map ? { emissiveMap: basic.map } : {}),
        emissiveIntensity: 1,
        roughness: 1,
        metalness: 0,
        side: basic.side,
      });
      basicCache.set(key, converted);
      ownedMaterials.push(converted);
    }
    mesh.material = converted;
  });
}

function buildRenderScene(
  content: THREE.Group,
  model: ElevationModel,
  ownedMaterials: THREE.Material[],
  ownedGeometries: THREE.BufferGeometry[],
  ownedTextures: THREE.Texture[],
  sunDir: THREE.Vector3,
  sheet?: {
    extraObjects: THREE.Object3D[];
    faceToward: THREE.Vector3 | null;
    sunPosition: THREE.Vector3 | null;
  }
): { scene: THREE.Scene; mergeStats: PathTracerMergeStats } {
  const scene = new THREE.Scene();
  // Clone the live building + setting. Lines (plot outline) carry no solid
  // geometry and the tracer cannot shade them — drop them from the clone.
  const clone = new THREE.Group();
  clone.name = 'PathTracerClone';
  clone.add(content.clone(true));
  // Sheet dressing (backdrop bands/sky plane, vegetation billboards,
  // ground line) clones in too, so the traced background is the raster
  // sheet's background — unchanged.
  if (sheet) {
    for (const extra of sheet.extraObjects) clone.add(extra.clone(true));
  }
  // Always strip invisible subtrees (gizmos, hidden sides/compound) in
  // BOTH preview and sheet so they never bake into merged meshes.
  pruneInvisible(clone);
  // Stage 3: the path tracer's scene generator does not expand
  // InstancedMesh, so de-instance the clone (live scene stays instanced).
  expandInstancedMeshes(clone);
  const lines: THREE.Object3D[] = [];
  clone.traverse((child) => {
    if ((child as THREE.Line).isLine) lines.push(child);
  });
  for (const line of lines) line.parent?.remove(line);
  convertGlassAndGlow(clone, ownedMaterials);
  if (sheet) {
    convertSheetDressing(
      clone,
      ownedMaterials,
      ownedGeometries,
      ownedTextures,
      sheet.faceToward
    );
  }
  // Stage 4: merged de-instanced clone — one mesh per material, world
  // transforms baked, identical surfaces (faster BVH, fewer slots).
  const mergeStats = mergeMeshesByMaterial(clone, ownedGeometries);
  scene.add(clone);

  // Single sun; HDR sky environment carries bounce lighting.
  const W = model.plotWidthInches * IN;
  const D = Math.min(35, Math.max(15, W * 0.8));
  const cx = W / 2;
  const cz = D / 2;
  const sun = new THREE.DirectionalLight(0xfff1dc, 3.1);
  if (sheet?.sunPosition) {
    // Same sun direction as the raster sheet (shadows fall the same way).
    sun.position.copy(sheet.sunPosition);
  } else {
    sun.position.set(cx + 55, 85, cz + 70);
  }
  sun.target.position.set(cx, 12, cz);
  scene.add(sun);
  scene.add(sun.target);
  // No secondary fill: HDR sky environment provides bounce; a second
  // directional light cast fake double shadows.
  sunDir.copy(sun.position.clone().sub(sun.target.position).normalize());

  return { scene, mergeStats };
}

/** Camera position for a preset, same framing maths as the live 3D view. */
function cameraForPreset(
  presetId: RenderCameraId,
  model: ElevationModel,
  liveCamera: THREE.PerspectiveCamera,
  liveTarget: THREE.Vector3
): { position: THREE.Vector3; target: THREE.Vector3 } {
  if (presetId === 'current') {
    return {
      position: liveCamera.position.clone(),
      target: liveTarget.clone(),
    };
  }
  const p = RENDER_CAMERA_PRESETS[presetId];
  const W = model.plotWidthInches * IN;
  const H = model.totalHeightInches * IN;
  const D = Math.min(35, Math.max(15, W * 0.8));
  const target = new THREE.Vector3(W / 2, H * 0.38, D * 0.42);
  const r = 0.5 * Math.sqrt(W * W + H * H + D * D);
  const fovDeg = presetId === 'aerial' ? 38 : 30;
  const dist =
    (r / Math.sin(THREE.MathUtils.degToRad(fovDeg / 2))) * 1.04 * p.distMul;
  const az = THREE.MathUtils.degToRad(p.azimuth);
  const el = THREE.MathUtils.degToRad(p.elevation);
  return {
    position: new THREE.Vector3(
      target.x + dist * Math.sin(az) * Math.cos(el),
      Math.max(5.5, target.y + dist * Math.sin(el)),
      target.z + dist * Math.cos(az) * Math.cos(el)
    ),
    target,
  };
}

// ---------------------------------------------------------------------------
// Backends
// ---------------------------------------------------------------------------

interface RenderBackend {
  kind: 'webgpu' | 'webgl';
  canvas: HTMLCanvasElement;
  renderSample: () => void;
  sampleCount: () => number | Promise<number>;
  dispose: () => void;
}

type RenderCamera = THREE.PerspectiveCamera | THREE.OrthographicCamera;

async function createWebGpuBackend(
  offscreen: HTMLCanvasElement,
  scene: THREE.Scene,
  camera: RenderCamera,
  quality: (typeof QUALITY_PRESETS)[QualityId],
  sheetGrade = false
): Promise<RenderBackend> {
  const { WebGPURenderer } = await import('three/webgpu');
  const { WebGPUPathTracer } = await import('three-gpu-pathtracer/webgpu');
  const renderer = new WebGPURenderer({
    canvas: offscreen,
    antialias: false,
  }) as unknown as {
    init: () => Promise<void>;
    setSize: (w: number, h: number, updateStyle: boolean) => void;
    setPixelRatio: (r: number) => void;
    dispose: () => void;
    toneMapping: THREE.ToneMapping;
    toneMappingExposure: number;
  };
  // AgX in both preview and sheet (preview previously clipped plaster
  // at NoToneMapping). Sheet keeps 1.18 to match raster sheet grade.
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = sheetGrade ? 1.18 : 1.04;
  await renderer.init();
  renderer.setPixelRatio(1);
  renderer.setSize(quality.width, quality.height, false);
  const tracer = new WebGPUPathTracer(renderer as never);
  tracer.maxBounces = quality.bounces;
  tracer.maxSamples = quality.samples;
  tracer.renderScale = 1;
  tracer.setScene(scene, camera);
  let cachedSamples = 0;
  let lastPoll = 0;
  return {
    kind: 'webgpu',
    canvas: offscreen,
    renderSample: () => tracer.renderSample(),
    sampleCount: async () => {
      const now = performance.now();
      if (now - lastPoll < 400) return cachedSamples;
      lastPoll = now;
      try {
        const c = await tracer.getSampleCountsAsync();
        cachedSamples = Math.floor(c?.min ?? c?.avg ?? cachedSamples);
      } catch {
        // keep the last known count
      }
      return cachedSamples;
    },
    dispose: () => {
      try {
        tracer.dispose?.();
      } catch {
        // best effort
      }
      renderer.dispose();
    },
  };
}

async function createWebGlBackend(
  offscreen: HTMLCanvasElement,
  scene: THREE.Scene,
  camera: RenderCamera,
  quality: (typeof QUALITY_PRESETS)[QualityId],
  sheetGrade = false
): Promise<RenderBackend> {
  const { WebGLPathTracer } = await import('three-gpu-pathtracer');
  const renderer = new THREE.WebGLRenderer({
    canvas: offscreen,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  // AgX in both preview and sheet (preview previously clipped plaster
  // at NoToneMapping). Sheet keeps 1.18 to match raster sheet grade.
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = sheetGrade ? 1.18 : 1.04;
  if (!renderer.getContext()) {
    renderer.dispose();
    throw new Error('WebGL2 is not available in this browser.');
  }
  renderer.setPixelRatio(1);
  renderer.setSize(quality.width, quality.height, false);
  const tracer = new WebGLPathTracer(renderer);
  tracer.bounces = quality.bounces;
  tracer.transmissiveBounces = quality.bounces;
  tracer.renderDelay = 0;
  tracer.minSamples = 1;
  tracer.fadeDuration = 0;
  tracer.dynamicLowRes = false;
  tracer.renderScale = 1;
  tracer.setScene(scene, camera);
  return {
    kind: 'webgl',
    canvas: offscreen,
    renderSample: () => tracer.renderSample(),
    // The WebGL tracer renders the target in tiles and bumps `samples` by
    // 1/totalTiles per tile (9 tiles at 1080p) — floor so the UI shows whole
    // samples (1, 2, 3…) instead of 0.11 / 0.22 mid-pass fractions.
    sampleCount: () => Math.floor(tracer.samples),
    dispose: () => {
      try {
        (tracer as unknown as { dispose?: () => void }).dispose?.();
      } catch {
        // best effort
      }
      renderer.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export interface RenderModeProps {
  content: THREE.Group;
  model: ElevationModel;
  liveCamera: THREE.PerspectiveCamera;
  liveTarget: THREE.Vector3;
  /** Base file name for the PNG download, e.g. "facade-3d". */
  fileBase: string;
  onClose: () => void;
  /** Fallback: run the existing raster 4K PNG download instead. */
  onRasterFallback: () => void;
  /**
   * Stage 4: 'sheet' = Path Traced quality inside the Render Sheet.
   * Camera/side come from the sheet (true ortho elevation or hero 3/4,
   * copied from the live sheet cameras), the backdrop/vegetation/ground
   * line clone in so the background is unchanged, samples progress with
   * cancel, PNG unlocks after 16 samples, and phones get a raster-first
   * gate instead of an auto-started heavy trace.
   */
  variant?: 'preview' | 'sheet';
  sheetCamera?: 'ortho' | 'hero';
  sheetSideLabel?: string;
  liveOrthoCamera?: THREE.OrthographicCamera | null;
  /** Scene dressing to clone in (backdrop, vegetation, ground line). */
  extraObjects?: THREE.Object3D[];
  skyColors?: SheetSkyColors;
  sunPosition?: THREE.Vector3 | null;
}

type RenderStage =
  | 'idle'
  | 'building'
  | 'rendering'
  | 'done'
  | 'stopped'
  | 'error';

export function RenderMode({
  content,
  model,
  liveCamera,
  liveTarget,
  fileBase,
  onClose,
  onRasterFallback,
  variant = 'preview',
  sheetCamera = 'ortho',
  sheetSideLabel = 'Front',
  liveOrthoCamera = null,
  extraObjects,
  skyColors,
  sunPosition = null,
}: RenderModeProps) {
  const isSheet = variant === 'sheet';
  // Phone gate: small or coarse-pointer screens never auto-start a trace;
  // Draft + one-tap raster fallback instead (sell-safe on weak GPUs).
  const isPhone =
    typeof window !== 'undefined' &&
    (Math.min(window.innerWidth, window.innerHeight) < 700 ||
      window.matchMedia?.('(pointer: coarse)').matches === true);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const backendRef = useRef<RenderBackend | null>(null);
  const rafRef = useRef(0);
  const stopRef = useRef(false);
  const pauseRef = useRef(false);
  const mountedRef = useRef(true);
  const runIdRef = useRef(0);
  const renderSceneRef = useRef<RenderSceneBuild | null>(null);
  const startTimeRef = useRef(0);
  const [stage, setStage] = useState<RenderStage>('idle');
  const [engine, setEngine] = useState<'webgpu' | 'webgl' | null>(null);
  const [sceneReady, setSceneReady] = useState(false);
  const [quality, setQuality] = useState<QualityId>(() => {
    if (!isSheet) return 'quick';
    try {
      const saved = window.localStorage.getItem(
        'facade-pathtracer-quality'
      ) as QualityId | null;
      if (saved && SHEET_QUALITY_IDS.includes(saved)) return saved;
    } catch {
      // storage unavailable — fall through to the device default
    }
    return isPhone ? 'draft' : 'standard';
  });
  const [cameraId, setCameraId] = useState<RenderCameraId>('corner');
  const [samples, setSamples] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const target = QUALITY_PRESETS[quality].samples;

  const setStatus = useCallback((s: string) => {
    (window as unknown as { __renderStatus?: string }).__renderStatus = s;
  }, []);

  const disposeBackend = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    backendRef.current?.dispose();
    backendRef.current = null;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !exporting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      mountedRef.current = false;
      runIdRef.current += 1;
      window.removeEventListener('keydown', onKey);
    };
  }, [exporting, onClose]);

  // Build the render scene once while the panel is open; reuse it across
  // restarts (only the camera changes). The scene is only usable once the
  // procedural sky environment has been generated and attached.
  useEffect(() => {
    const ownedMaterials: THREE.Material[] = [];
    const ownedGeometries: THREE.BufferGeometry[] = [];
    const ownedTextures: THREE.Texture[] = [];
    const sunDir = new THREE.Vector3();
    const { scene, mergeStats } = buildRenderScene(
      content,
      model,
      ownedMaterials,
      ownedGeometries,
      ownedTextures,
      sunDir,
      isSheet
        ? {
            extraObjects: extraObjects ?? [],
            faceToward:
              sheetCamera === 'hero' ? liveCamera.position.clone() : null,
            sunPosition,
          }
        : undefined
    );
    (window as unknown as { __sheetPathTracer?: unknown }).__sheetPathTracer =
      isSheet
        ? { camera: sheetCamera, side: sheetSideLabel, mergeStats }
        : undefined;
    let cancelled = false;
    let envTex: THREE.Texture | null = null;
    void makeSkyEnv(sunDir, isSheet ? skyColors : undefined)
      .then((tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        envTex = tex;
        scene.environment = tex;
        scene.background = tex;
        scene.backgroundIntensity = 1;
        // The sky alone leaves the camera-facing (shadow) side too dark —
        // the raster view has hemisphere + ambient fill the tracer ignores.
        // Boost the environment's contribution so shadow faces stay readable.
        scene.environmentIntensity = 1.05;
        renderSceneRef.current = {
          scene,
          ownedMaterials,
          ownedGeometries,
          ownedTextures,
          mergeStats,
          envTex: tex,
        };
        setSceneReady(true);
      })
      .catch(() => {
        // Sky failed — tracer can still render with sun light.
        if (!cancelled) {
          renderSceneRef.current = {
            scene,
            ownedMaterials,
            ownedGeometries,
            ownedTextures,
            mergeStats,
            envTex: null as unknown as THREE.Texture,
          };
          setSceneReady(true);
        }
      });
    return () => {
      cancelled = true;
      disposeBackend();
      envTex?.dispose();
      for (const m of ownedMaterials) m.dispose();
      for (const g of ownedGeometries) g.dispose();
      for (const tx of ownedTextures) tx.dispose();
      renderSceneRef.current = null;
    };
    // Build once per mount; the design is frozen while the panel is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Elapsed timer while rendering.
  useEffect(() => {
    if (stage !== 'rendering') return;
    const t = window.setInterval(() => {
      setElapsed(Math.round((performance.now() - startTimeRef.current) / 1000));
    }, 500);
    return () => window.clearInterval(t);
  }, [stage]);

  const startRender = useCallback(async () => {
    const myRunId = ++runIdRef.current;
    const build = renderSceneRef.current;
    if (!build || !previewRef.current) {
      setError('Render scene is still building — press Render again in a few seconds.');
      setStage('error');
      return;
    }
    disposeBackend();
    stopRef.current = false;
    setError(null);
    setSamples(0);
    setElapsed(0);
    setStage('building');
    setStatus('building');
    // Let the "Building…" paint before the (synchronous, seconds-long)
    // BVH build blocks the main thread.
    await new Promise((r) => window.setTimeout(r, 60));
    if (!mountedRef.current || runIdRef.current !== myRunId) return;

    const q = QUALITY_PRESETS[quality];
    const offscreen =
      offscreenRef.current ?? document.createElement('canvas');
    offscreenRef.current = offscreen;
    offscreen.width = q.width;
    offscreen.height = q.height;

    let camera: RenderCamera;
    if (isSheet && sheetCamera === 'ortho' && liveOrthoCamera) {
      // True orthographic elevation — three-gpu-pathtracer 0.0.28 supports
      // ortho cameras in both backends (WebGL CAMERA_TYPE=1 parallel rays;
      // WebGPU isOrthographicCamera branch), so no narrow-FOV fake is
      // needed. Copy the live sheet frustum (zoom/pan preserved), refit
      // the width to the render aspect without distortion.
      const live = liveOrthoCamera;
      const halfHeight =
        (live.top - live.bottom) / 2 / Math.max(0.01, live.zoom);
      const halfWidth = halfHeight * (q.width / q.height);
      const ortho = new THREE.OrthographicCamera(
        -halfWidth,
        halfWidth,
        halfHeight,
        -halfHeight,
        live.near,
        Math.max(live.far, 900)
      );
      ortho.position.copy(live.position);
      ortho.quaternion.copy(live.quaternion);
      ortho.updateMatrixWorld(true);
      camera = ortho;
    } else if (isSheet) {
      // Hero 3/4: copy the live sheet perspective camera exactly (orbit
      // included), only the aspect follows the render size.
      const hero = new THREE.PerspectiveCamera(
        liveCamera.fov,
        q.width / q.height,
        liveCamera.near,
        Math.max(liveCamera.far, 900)
      );
      hero.position.copy(liveCamera.position);
      hero.quaternion.copy(liveCamera.quaternion);
      hero.updateMatrixWorld(true);
      camera = hero;
    } else {
      const { position, target: lookAt } = cameraForPreset(
        cameraId,
        model,
        liveCamera,
        liveTarget
      );
      const fov =
        cameraId === 'corner' || cameraId === 'front' ? 30 : 38;
      const persp = new THREE.PerspectiveCamera(
        fov,
        q.width / q.height,
        1.5,
        620
      );
      if (cameraId === 'corner' || cameraId === 'front') {
        persp.setViewOffset(
          q.width,
          q.height,
          0,
          Math.round(q.height * -0.07),
          q.width,
          q.height
        );
      }
      persp.position.copy(position);
      persp.lookAt(lookAt);
      persp.updateMatrixWorld(true);
      camera = persp;
    }

    const preview = previewRef.current;
    const targetPreviewW = 1280;
    const targetPreviewH = Math.max(
      1,
      Math.round(targetPreviewW * (q.height / q.width))
    );
    if (preview.width !== targetPreviewW || preview.height !== targetPreviewH) {
      preview.width = targetPreviewW;
      preview.height = targetPreviewH;
    }
    const pctx = preview.getContext('2d');
    const drawPreview = () => {
      if (!pctx || !preview) return;
      pctx.fillStyle = '#0f172a';
      pctx.fillRect(0, 0, preview.width, preview.height);
      const s = Math.min(
        preview.width / q.width,
        preview.height / q.height
      );
      const dw = q.width * s;
      const dh = q.height * s;
      pctx.drawImage(offscreen, (preview.width - dw) / 2, (preview.height - dh) / 2, dw, dh);
    };

    try {
      let backend: RenderBackend;
      const gpu = (
        navigator as {
          gpu?: { requestAdapter?: () => Promise<unknown> };
        }
      ).gpu;
      const hasWebGpuAdapter = gpu?.requestAdapter
        ? await gpu.requestAdapter().then(
            (adapter) => Boolean(adapter),
            () => false
          )
        : false;
      if (hasWebGpuAdapter) {
        try {
          backend = await createWebGpuBackend(offscreen, build.scene, camera, q, isSheet);
        } catch (e) {
          // WebGPU failed (driver / init) — fall through to WebGL.
          setStatus(`webgpu-failed:${e instanceof Error ? e.message : String(e)}`);
          backend = await createWebGlBackend(offscreen, build.scene, camera, q, isSheet);
        }
      } else {
        backend = await createWebGlBackend(offscreen, build.scene, camera, q, isSheet);
      }
      if (!mountedRef.current || stopRef.current || runIdRef.current !== myRunId) {
        backend.dispose();
        return;
      }
      backendRef.current = backend;
      setEngine(backend.kind);
      setStage('rendering');
      setStatus(`rendering:${backend.kind}:0`);
      startTimeRef.current = performance.now();

      const loop = async () => {
        if (!mountedRef.current || stopRef.current || runIdRef.current !== myRunId || !backendRef.current) return;
        if (pauseRef.current) {
          rafRef.current = requestAnimationFrame(() => void loop());
          return;
        }
        try {
          backend.renderSample();
        } catch (e) {
          disposeBackend();
          setError(
            `Render failed: ${e instanceof Error ? e.message : String(e)}`
          );
          setStage('error');
          setStatus('error');
          return;
        }
        drawPreview();
        const n = await backend.sampleCount();
        setSamples(n);
        setStatus(`rendering:${backend.kind}:${n}`);
        if (n >= q.samples) {
          setStage('done');
          setStatus(`done:${backend.kind}:${n}`);
          drawPreview();
          return;
        }
        rafRef.current = requestAnimationFrame(() => void loop());
      };
      rafRef.current = requestAnimationFrame(() => void loop());
    } catch (e) {
      disposeBackend();
      setError(
        e instanceof Error
          ? e.message
          : 'No GPU path tracing available in this browser.'
      );
      setStage('error');
      setStatus('error');
    }
  }, [
    quality,
    cameraId,
    model,
    liveCamera,
    liveTarget,
    disposeBackend,
    setStatus,
    isSheet,
    sheetCamera,
    liveOrthoCamera,
  ]);

  // Sheet: choosing Path Traced is the intent — auto-start on desktop.
  // Phones wait at the gate (Draft or raster) instead.
  const autoStartedRef = useRef(false);
  useEffect(() => {
    if (!isSheet || isPhone || !sceneReady || autoStartedRef.current) return;
    autoStartedRef.current = true;
    void startRender();
  }, [isSheet, isPhone, sceneReady, startRender]);

  // Sheet quality switch restarts the trace at the new size/samples and
  // remembers the choice for next time.
  const restartOnQualityRef = useRef(false);
  useEffect(() => {
    if (!isSheet) return;
    try {
      window.localStorage.setItem('facade-pathtracer-quality', quality);
    } catch {
      // storage unavailable — choice still applies for this session
    }
    if (restartOnQualityRef.current && sceneReady) {
      restartOnQualityRef.current = false;
      void startRender();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quality]);

  const stopRender = useCallback(() => {
    stopRef.current = true;
    cancelAnimationFrame(rafRef.current);
    if (backendRef.current) {
      setStage('stopped');
      setStatus(`stopped:${samples}`);
    }
  }, [samples]);

  const exportPng = useCallback(() => {
    const backend = backendRef.current;
    const offscreen = offscreenRef.current;
    if (!backend || !offscreen || exporting) return;
    setExporting(true);
    // Pause the progressive loop while capturing so the PNG is one
    // coherent sample count; resume afterwards if still rendering.
    pauseRef.current = true;
    try {
      // WebGPU canvases don't preserve buffer: one final sample in same
      // task. WebGL has preserveDrawingBuffer, no extra sample needed.
      if (backend.kind === 'webgpu') backend.renderSample();
      offscreen.toBlob((blob) => {
        if (blob) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          const q = QUALITY_PRESETS[quality];
          a.download = isSheet
            ? `${fileBase}-${sheetSideLabel.toLowerCase().replace(/\s+/g, '-')}-${sheetCamera}-pathtraced-${samples}s-${q.width}x${q.height}.png`
            : `${fileBase}-render-${q.width}x${q.height}.png`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 5000);
          setStatus(`exported:${q.width}x${q.height}:${samples}`);
        }
        pauseRef.current = false;
        if (mountedRef.current) setExporting(false);
      }, 'image/png');
    } catch {
      pauseRef.current = false;
      if (mountedRef.current) setExporting(false);
    }
  }, [
    exporting,
    fileBase,
    quality,
    setStatus,
    isSheet,
    sheetCamera,
    sheetSideLabel,
    samples,
  ]);

  const progress = Math.min(100, Math.round((samples / target) * 100));
  const canExport = isSheet
    ? samples >= Math.min(SHEET_MIN_EXPORT_SAMPLES, target) &&
      stage !== 'building' &&
      stage !== 'error'
    : (stage === 'done' || stage === 'stopped') && samples > 0;
  const etaSeconds =
    stage === 'rendering' && samples >= 2 && elapsed > 0
      ? Math.max(0, Math.round((elapsed / samples) * (target - samples)))
      : null;
  const mergeStats = renderSceneRef.current?.mergeStats;

  return (
    <div
      className="absolute inset-0 z-40 flex flex-col bg-[#0B1220]/92 text-slate-100"
      data-testid={isSheet ? 'sheet-pathtracer' : 'render-mode'}
      data-sheet-camera={isSheet ? sheetCamera : undefined}
      data-stage={stage}
      data-samples={samples}
      data-engine={engine ?? undefined}
      role="region"
      aria-label={
        isSheet
          ? `Path-traced render sheet, ${sheetSideLabel} ${
              sheetCamera === 'ortho' ? 'orthographic elevation' : 'hero view'
            }`
          : 'Path-traced render mode'
      }
    >
      {/* Header — solid background so the 3D view's own toolbar behind the
          semi-transparent overlay can't ghost through this strip. */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-700/70 bg-[#0B1220]">
        <Sparkles className="w-4 h-4 text-amber-300" aria-hidden="true" />
        <span className="text-sm font-semibold">
          {isSheet
            ? `Path Traced · ${sheetSideLabel} ${
                sheetCamera === 'ortho' ? 'Ortho Elevation' : 'Hero 3/4'
              }`
            : 'Render — Twinmotion-style still'}
        </span>
        <span className="text-[11px] text-slate-400">
          {isSheet
            ? sheetCamera === 'ortho'
              ? 'True orthographic · progressive samples · same background'
              : 'Progressive samples · same background'
            : 'Path-traced · starts grainy, cleans up as samples pile up'}
        </span>
        {engine && (
          <span className="ml-1 rounded bg-slate-700/70 px-2 py-0.5 text-[11px] font-mono">
            {engine === 'webgpu' ? 'WebGPU' : 'WebGL2 (fallback)'}
          </span>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label={isSheet ? 'Back to Photoreal raster sheet' : 'Close render mode'}
          className="ml-auto w-8 h-8 rounded-md bg-white/10 hover:bg-white/20 inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Preview — transparent until the first traced frame is drawn, so
          the live raster 3D view shows through dimmed while idle instead
          of a black void. */}
      <div className="relative flex-1 min-h-0">
        <canvas
          ref={previewRef}
          width={960}
          height={540}
          className="absolute inset-0 w-full h-full object-contain bg-[#0B1220]"
          aria-label="Render preview"
        />
        {(stage === 'idle' || stage === 'building') && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-center px-4">
            {stage === 'building' ? (
              <>
                <span className="text-sm font-medium">Building render scene…</span>
                <span className="text-xs text-slate-400">
                  Baking light paths for the building (a few seconds)
                </span>
              </>
            ) : isSheet && isPhone ? (
              <>
                <span className="text-sm font-medium">
                  Phone detected — path tracing is heavy here
                </span>
                <span className="text-xs text-slate-400 max-w-md">
                  Draft traces {QUALITY_PRESETS.draft.width}×
                  {QUALITY_PRESETS.draft.height} at{' '}
                  {QUALITY_PRESETS.draft.samples} samples and can be
                  cancelled any time. The fast Photoreal raster sheet is one
                  tap away and uses no extra battery.
                </span>
                <div className="flex gap-2 mt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (quality === 'draft') {
                        void startRender();
                      } else {
                        restartOnQualityRef.current = true;
                        setQuality('draft');
                      }
                    }}
                    disabled={!sceneReady}
                    className="h-9 px-3 rounded-md bg-amber-400 text-slate-900 text-xs font-semibold hover:bg-amber-300 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
                  >
                    {sceneReady ? 'Start Draft trace' : 'Preparing…'}
                  </button>
                  <button
                    type="button"
                    onClick={onRasterFallback}
                    className="h-9 px-3 rounded-md bg-white text-slate-900 text-xs font-semibold hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                  >
                    Use raster (fast)
                  </button>
                </div>
              </>
            ) : (
              <>
                <span className="text-sm font-medium">
                  {isSheet
                    ? 'Path tracing starts automatically'
                    : 'Pick a view and a quality, then press Render'}
                </span>
                <span className="text-xs text-slate-400 max-w-md">
                  The render traces real light through your facade — soft
                  shadows, bounced light, plain glass. It starts grainy and
                  sharpens sample by sample. Your design is untouched.
                </span>
              </>
            )}
          </div>
        )}
        {stage === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 text-center px-4">
            <AlertTriangle className="w-6 h-6 text-amber-300" aria-hidden="true" />
            <p className="text-sm font-medium">This browser can&apos;t path-trace</p>
            <p className="text-xs text-slate-400 max-w-md">{error}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onRasterFallback}
                className="h-9 px-3 rounded-md bg-amber-400 text-slate-900 text-xs font-semibold hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
              >
                {isSheet ? 'Use raster sheet (fast)' : 'Use 4K PNG instead'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-3 rounded-md bg-white/10 text-xs font-medium hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                {isSheet ? 'Back to Photoreal' : 'Back to 3D view'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Progress */}
      {(stage === 'rendering' || stage === 'done' || stage === 'stopped') && (
        <div className="px-3 pt-2">
          <div className="flex items-center justify-between text-[11px] text-slate-300">
            <span className="font-mono tabular-nums">
              {samples} / {target} samples · {progress}%
            </span>
            <span className="font-mono tabular-nums">
              {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')} elapsed
              {etaSeconds !== null
                ? ` · ~${Math.floor(etaSeconds / 60)}:${String(etaSeconds % 60).padStart(2, '0')} left`
                : ''}
              {stage === 'done' ? ' · finished' : stage === 'stopped' ? ' · cancelled' : ''}
            </span>
          </div>
          {isSheet && mergeStats && (
            <div className="mt-0.5 text-[10px] text-slate-500 font-mono tabular-nums">
              Merged de-instanced clone: {mergeStats.meshesBefore} →{' '}
              {mergeStats.meshesAfter} meshes ·{' '}
              {Math.round(mergeStats.triangles / 1000)}k triangles
              {canExport
                ? ` · PNG ready at ${samples} samples`
                : ` · PNG unlocks at ${Math.min(SHEET_MIN_EXPORT_SAMPLES, target)} samples`}
            </div>
          )}
          <div className="mt-1 h-1.5 rounded bg-slate-700/70 overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-[width] duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Controls — solid background like the header, for the same reason. */}
      <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 bg-[#0B1220]">
        {isSheet ? (
          <button
            type="button"
            onClick={onRasterFallback}
            className="h-8 px-2.5 rounded-md bg-white/10 text-slate-200 text-[11px] font-medium hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            title="Instant Photoreal raster sheet — no tracing, phone-safe"
          >
            Raster (fast)
          </button>
        ) : (
        <div className="flex items-center gap-1">
          {(Object.keys(RENDER_CAMERA_PRESETS) as RenderCameraId[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setCameraId(id)}
              disabled={stage === 'rendering' || stage === 'building'}
              aria-pressed={cameraId === id}
              className={`h-8 px-2.5 rounded-md text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:opacity-50 ${
                cameraId === id
                  ? 'bg-amber-400 text-slate-900'
                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              {RENDER_CAMERA_PRESETS[id].label}
            </button>
          ))}
        </div>
        )}
        <span className="text-slate-600">|</span>
        <div className="flex items-center gap-1">
          {(isSheet ? SHEET_QUALITY_IDS : PREVIEW_QUALITY_IDS).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (isSheet && id !== quality && stage !== 'idle') {
                  restartOnQualityRef.current = true;
                }
                setQuality(id);
              }}
              disabled={
                stage === 'building' || (!isSheet && stage === 'rendering')
              }
              aria-pressed={quality === id}
              title={QUALITY_PRESETS[id].hint}
              className={`h-8 px-2.5 rounded-md text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:opacity-50 ${
                quality === id
                  ? 'bg-amber-400 text-slate-900'
                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              {QUALITY_PRESETS[id].label} · {QUALITY_PRESETS[id].width}×
              {QUALITY_PRESETS[id].height}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-slate-400 hidden lg:inline">
          {QUALITY_PRESETS[quality].hint}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          {stage === 'rendering' ? (
            <button
              type="button"
              onClick={stopRender}
              className="h-9 px-3 rounded-md bg-white/10 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              <Square className="w-3.5 h-3.5" aria-hidden="true" />
              {isSheet ? 'Cancel' : 'Stop'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startRender()}
              disabled={stage === 'building' || !sceneReady}
              title={!sceneReady ? 'Preparing render scene…' : undefined}
              className="h-9 px-3 rounded-md bg-amber-400 text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-amber-300 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              {!sceneReady
                ? 'Preparing…'
                : stage === 'done' || stage === 'stopped'
                  ? 'Render again'
                  : 'Render'}
            </button>
          )}
          <button
            type="button"
            onClick={exportPng}
            disabled={!canExport || exporting}
            className="h-9 px-3 rounded-md bg-white text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-200 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            {exporting
              ? 'Exporting…'
              : isSheet
                ? canExport
                  ? `PNG · ${samples} samples`
                  : `PNG after ${Math.min(SHEET_MIN_EXPORT_SAMPLES, target)} samples`
                : 'Export PNG'}
          </button>
        </div>
      </div>
    </div>
  );
}
