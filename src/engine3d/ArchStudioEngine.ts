import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  type ElevationModel,
  type ParapetStyle,
  type WallFinish,
  formatFeetToFeetInches,
  formatInches,
} from '../lib/elevation';
import type { FacadeElement, FacadeSide } from '../lib/elements';
import type { FloorMaterialAssignment } from '../lib/materialLibrary';
import type { ParapetColors } from '../lib/parapetDesigns';
import type { ArchAoComposer } from '../lib/archAoComposer';
import {
  type ArchAoMode,
  readStoredAoMode,
  readStoredHdriEnabled,
} from '../lib/archRenderPrefs';
import {
  type ArchSunSettings,
  readStoredSunSettings,
} from '../lib/archDepthEngine';
import { realSunShadow } from '../lib/archSunCalc';
import { createArchHdriEquirectTexture } from '../lib/archHdriEnvironment';
import { updateFenestraShared } from '../lib/archFenestra';
import {
  type ArchCameraPreset,
  ArchThreeStudioController,
  type ThreeStudioMode,
  applyArchCameraPreset,
} from '../lib/archThreeStudioModes';
import { type InstancingStats, meshWorldMatrices } from '../lib/archInstancing';
import {
  IN,
  SHARED_ENGINE_GEOS,
  buildingDepthFt,
  mulberry,
  sideModelFor,
} from './archGeometryKernel';
import { buildFourSideFacadeScene } from './ArchEnvelopeBuilder';
import { buildElement } from './ArchElementRegistry';

// ---------------------------------------------------------------------------
// Public Types
// ---------------------------------------------------------------------------

export type ViewportCameraPreset =
  | 'corner'
  | 'hero'
  | 'street'
  | 'front'
  | 'ortho'
  | 'aerial';

export type EngineLookMode =
  | 'photoreal'
  | 'exact'
  | 'sketchup'
  | 'clay'
  | 'hand-rendered';

export type SketchUpStyleMode = 'textures' | 'shaded' | 'hidden' | 'mono';

export type SheetRenderVariant = 'photoreal' | 'clay' | 'pathtraced' | null;

export interface ArchSceneDataInput {
  model: ElevationModel;
  elements: readonly FacadeElement[];
  activeSide: FacadeSide;
  cornerSide: 'left' | 'right';
  sideWidthsFeet?: Record<FacadeSide, number>;
  floorColors: Record<number, string>;
  floorFinishes?: Record<number, WallFinish>;
  floorMaterials?: Record<number, FloorMaterialAssignment>;
  parapetStyle: ParapetStyle;
  parapetColors?: ParapetColors;
  sheetRenderMode?: SheetRenderVariant;
  sheetCamera?: 'ortho' | 'hero';
  /** Bumped when vendor IndexedDB textures change to force a clean rebuild. */
  vendorVersion?: number;
}

export interface ArchEngineLookState {
  look: EngineLookMode;
  suStyle: SketchUpStyleMode;
  /** Decimal hour of day when manual time scrubbing is active (6.2 .. 20.2). */
  timeOfDay: number;
  /** Compass azimuth in degrees when manual sun control is active (-150..150). */
  sunAzimuthDeg: number;
  /** When true, sun direction comes from shared ArchSunSettings (archSunCalc). */
  syncRealSun: boolean;
  sunSettings: ArchSunSettings;
  aoEnabled: boolean;
  aoMode: ArchAoMode;
  hdriEnabled: boolean;
  bloomEnabled: boolean;
  twoPointPerspective: boolean;
  /** True when user explicitly toggles Exact Colour outside of Ortho. */
  forceExactColour: boolean;
}

export interface CameraHudSnapshot {
  az: number;
  el: number;
  zoom: number;
  fps: number;
}

export interface CleanPbrRestoreToken {
  wasExact: boolean;
  wasSu: boolean;
  wasStudioMode: ThreeStudioMode;
  wasSkyVisible: boolean;
}

interface FlyToAnim {
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
  t0: number;
  dur: number;
}

// ---------------------------------------------------------------------------
// Constants & Helpers
// ---------------------------------------------------------------------------

const CAMERA_CONFIGS: Record<
  Exclude<ViewportCameraPreset, 'ortho'>,
  { az: number; el: number; fov: number; distMul: number; eyeLevel: boolean }
> = {
  corner: { az: -30, el: 5, fov: 30, distMul: 1.24, eyeLevel: true },
  hero: { az: -26, el: 6, fov: 28, distMul: 1.22, eyeLevel: true },
  street: { az: 30, el: 3.5, fov: 26, distMul: 1.18, eyeLevel: true },
  front: { az: 0, el: 3, fov: 29, distMul: 1.2, eyeLevel: true },
  aerial: { az: -35, el: 42, fov: 36, distMul: 1.32, eyeLevel: false },
};

function isMobileHardware(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    Math.min(window.innerWidth, window.innerHeight) < 700 ||
    window.matchMedia?.('(pointer: coarse)').matches === true
  );
}

function buildDesignSignature(
  input: ArchSceneDataInput,
  fenestra: boolean,
  plants: boolean
): string | null {
  try {
    return JSON.stringify({
      model: input.model,
      elements: input.elements,
      cornerSide: input.cornerSide,
      sideWidthsFeet: input.sideWidthsFeet ?? null,
      floorColors: input.floorColors,
      floorFinishes: input.floorFinishes ?? null,
      floorMaterials: input.floorMaterials ?? null,
      parapetStyle: input.parapetStyle,
      parapetColors: input.parapetColors ?? null,
      vendorVersion: input.vendorVersion ?? 0,
      fenestra,
      plants,
    });
  } catch {
    return null;
  }
}

function fitOrthoFrustum(
  camera: THREE.OrthographicCamera,
  model: ElevationModel,
  aspect: number
): void {
  const W = model.plotWidthInches * IN;
  const H = model.totalHeightInches * IN;
  const margin = Math.max(3.6, Math.min(W, H) * 0.1);
  const safeAspect = Math.max(0.2, aspect || 1);
  const halfHeight = Math.max(H / 2 + margin, (W / 2 + margin) / safeAspect);
  const halfWidth = halfHeight * safeAspect;
  camera.left = -halfWidth;
  camera.right = halfWidth;
  camera.top = halfHeight;
  camera.bottom = -halfHeight;
  camera.updateProjectionMatrix();
}

/**
 * Safe tree disposal:
 * - Never disposes SHARED_ENGINE_GEOS (reused across rebuilds).
 * - Disposes InstancedMesh GPU buffers.
 * - Disposes cloned per-build textures while leaving shared micro-grain
 *   singleton textures (bump/roughness without map) intact.
 */
export function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
      (mesh as THREE.InstancedMesh).dispose();
    }
    if (mesh.geometry && !SHARED_ENGINE_GEOS.has(mesh.geometry)) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      // Cloned textured materials own their tiled map/normal/roughness clones;
      // flatMat shares a module-level plaster micro bump/roughness without a map.
      if (std.map && !m.userData?.__leafCard) {
        std.map.dispose();
        std.normalMap?.dispose();
        std.roughnessMap?.dispose();
        std.bumpMap?.dispose();
      }
      const spr = m as unknown as THREE.SpriteMaterial;
      if (spr.isSpriteMaterial && spr.map && !m.userData?.__sharedSpriteTex) {
        spr.map.dispose();
      }
      m.dispose();
    }
  });
  root.clear();
}

// ---------------------------------------------------------------------------
// ArchStudioEngine
// ---------------------------------------------------------------------------

export class ArchStudioEngine {
  readonly container: HTMLElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly content: THREE.Group;
  readonly perspectiveCamera: THREE.PerspectiveCamera;
  readonly orthoCamera: THREE.OrthographicCamera;
  readonly controls: OrbitControls;

  private activeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  private renderResolutionOverride: { width: number; height: number } | null = null;
  private readonly isMobile: boolean;
  private readonly maxPixelRatio: number;

  // Sky & Environment
  private readonly skyDome: THREE.Mesh;
  private readonly skyMaterial: THREE.ShaderMaterial;
  private readonly physicalSky: Sky;
  private readonly probeSkyScene: THREE.Scene;
  private readonly probeSky: Sky;
  private readonly clouds: THREE.Group;
  private readonly cloudTex: THREE.CanvasTexture;
  private readonly pmrem: THREE.PMREMGenerator;
  private roomEnvTex: THREE.Texture | null = null;
  private hdriEnvTex: THREE.Texture | null = null;
  private physicalEnvRT: THREE.WebGLRenderTarget | null = null;
  private pmremDirty = true;
  private lastPmremBake = 0;

  // Lighting
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly fillLight: THREE.DirectionalLight;
  private readonly groundBounceLight: THREE.DirectionalLight;
  private readonly skyBounceLight: THREE.DirectionalLight;
  private ledMaterials: THREE.MeshStandardMaterial[] = [];

  // Post-processing (Desktop HDR Bloom + lazy N8AO/GTAO composer)
  private bloomComposer: EffectComposer | null = null;
  private bloomRenderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private aoComposer: ArchAoComposer | null = null;
  private aoLoading = false;
  private aoFailed = false;

  // Look controllers & overlays
  private readonly studioCtrl = new ArchThreeStudioController();
  private exactApplied = false;
  private suApplied = false;
  private suOverlay: THREE.Group | null = null;
  private suSelectionBox: THREE.BoxHelper | null = null;

  // Live state
  private sceneInput: ArchSceneDataInput | null = null;
  private lastSignature: string | null = null;
  private sceneDims = { W: 30, H: 32, D: 26 };
  private prevDimsKey = '';
  private baseOrbitDist = 60;
  private cameraPreset: ViewportCameraPreset = 'corner';
  private fenestraWarmth = 0;
  private instancingStats: InstancingStats | null = null;

  private lookState: ArchEngineLookState = {
    look: 'photoreal',
    suStyle: 'textures',
    timeOfDay: 10.6,
    sunAzimuthDeg: -36,
    syncRealSun: true,
    sunSettings: readStoredSunSettings(),
    aoEnabled: true,
    aoMode: readStoredAoMode(),
    hdriEnabled: readStoredHdriEnabled(),
    bloomEnabled: true,
    twoPointPerspective: true,
    forceExactColour: false,
  };

  // Frame scheduling & telemetry
  private flyAnim: FlyToAnim | null = null;
  private rafId = 0;
  private disposed = false;
  private externalRenderPaused = false;
  private needsRender = true;
  private settleFramesRemaining = 24;
  private activeFrames = 0;
  private fpsWindowStart = performance.now();
  private currentFps = 0;
  private lastHud: CameraHudSnapshot = { az: -30, el: 5, zoom: 1, fps: 0 };
  private hudListener: ((hud: CameraHudSnapshot) => void) | null = null;

  constructor(
    container: HTMLElement,
    opts?: {
      onHudChange?: (hud: CameraHudSnapshot) => void;
      initialPreset?: ViewportCameraPreset;
      initialLook?: Partial<ArchEngineLookState>;
    }
  ) {
    this.container = container;
    this.hudListener = opts?.onHudChange ?? null;
    if (opts?.initialPreset) this.cameraPreset = opts.initialPreset;
    if (opts?.initialLook) {
      this.lookState = { ...this.lookState, ...opts.initialLook };
    }

    this.isMobile = isMobileHardware();
    this.maxPixelRatio = Math.min(
      window.devicePixelRatio || 1,
      this.isMobile ? 1.5 : 2.0
    );

    const w = Math.max(200, container.clientWidth);
    const h = Math.max(200, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.info.autoReset = false;
    this.renderer.setPixelRatio(this.maxPixelRatio);
    this.renderer.setSize(w, h, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.03;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#CFE0EE');
    this.scene.fog = new THREE.Fog(0xd8e4ee, 240, 560);

    // 1. Gradient Sky Dome (used by Exact / SketchUp / Clay / AO / RenderMode)
    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color('#2F6FAE') },
        mid: { value: new THREE.Color('#6FA8D8') },
        bot: { value: new THREE.Color('#B9D2E6') },
      },
      vertexShader:
        'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
        void main(){
          float h = normalize(vP).y;
          vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.65, h)) : mix(bot, mid, smoothstep(-0.08, 0.12, h));
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(430, 32, 16),
      this.skyMaterial
    );
    this.skyDome.name = 'GradientSkyDome';
    this.scene.add(this.skyDome);

    // 2. Physical Preetham Atmospheric Sky (visible in Photoreal + PMREM probe)
    this.physicalSky = new Sky();
    this.physicalSky.scale.setScalar(1100);
    this.physicalSky.name = 'PhysicalSky';
    this.scene.add(this.physicalSky);

    this.probeSkyScene = new THREE.Scene();
    this.probeSky = new Sky();
    this.probeSky.scale.setScalar(100);
    this.probeSkyScene.add(this.probeSky);

    // 3. Soft procedural sky clouds
    const { group: clouds, texture: cloudTex } = this.buildCloudSprites();
    this.clouds = clouds;
    this.cloudTex = cloudTex;
    this.scene.add(this.clouds);

    // 4. Environment PMREM generator + RoomEnvironment baseline
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();
    this.roomEnvTex = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    // 5. Physically grounded architectural lighting rig
    this.sunLight = new THREE.DirectionalLight('#FFF1DA', 3.15);
    this.sunLight.castShadow = true;
    const smSize = this.isMobile ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(smSize, smSize);
    this.sunLight.shadow.bias = -0.0003;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.radius = 2.6;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight('#C9E1F8', '#8D7E69', 0.76);
    this.scene.add(this.hemiLight);

    this.fillLight = new THREE.DirectionalLight('#DCEAF8', 0.34);
    this.scene.add(this.fillLight);
    this.scene.add(this.fillLight.target);

    this.groundBounceLight = new THREE.DirectionalLight('#E8D3AE', 0.1);
    this.scene.add(this.groundBounceLight);
    this.scene.add(this.groundBounceLight.target);

    this.skyBounceLight = new THREE.DirectionalLight('#CFE2F5', 0.14);
    this.scene.add(this.skyBounceLight);
    this.scene.add(this.skyBounceLight.target);

    // 6. Cameras & OrbitControls
    this.perspectiveCamera = new THREE.PerspectiveCamera(30, w / h, 1.0, 1500);
    this.orthoCamera = new THREE.OrthographicCamera(-20, 20, 20, -20, 2, 320);
    this.activeCamera = this.perspectiveCamera;

    this.controls = new OrbitControls(this.perspectiveCamera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 10;
    this.controls.maxDistance = 300;
    this.controls.minZoom = 0.35;
    this.controls.maxZoom = 8;
    this.controls.minPolarAngle = 0.08;
    this.controls.maxPolarAngle = 1.52;
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = true;
    this.controls.zoomSpeed = 1.1;
    this.controls.panSpeed = 0.9;
    this.controls.rotateSpeed = 0.9;

    this.controls.addEventListener('start', () => {
      this.flyAnim = null;
      this.requestRender(16);
    });
    this.controls.addEventListener('change', () => {
      this.requestRender(14);
    });

    // 7. Root content group holding all 4 sides + site setting
    this.content = new THREE.Group();
    this.content.name = 'ArchFacadeContent';
    this.scene.add(this.content);

    // 8. Desktop HDR 4x MSAA Bloom Composer (bypassed on mobile to guard VRAM)
    if (!this.isMobile) {
      const rt = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        samples: 4,
      });
      this.bloomComposer = new EffectComposer(this.renderer, rt);
      this.bloomRenderPass = new RenderPass(this.scene, this.activeCamera);
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.24, 0.42, 1.15);
      const outputPass = new OutputPass();
      this.bloomComposer.addPass(this.bloomRenderPass);
      this.bloomComposer.addPass(this.bloomPass);
      this.bloomComposer.addPass(outputPass);
    }

    this.applyLightingAndEnvironment(true);
    this.startLoop();
  }

  // -------------------------------------------------------------------------
  // Public Accessors (for ArchInteractionController, ArchExportBridge, RenderMode)
  // -------------------------------------------------------------------------

  getActiveCamera(): THREE.PerspectiveCamera | THREE.OrthographicCamera {
    return this.activeCamera;
  }

  getCameraPreset(): ViewportCameraPreset {
    return this.cameraPreset;
  }

  getSceneInput(): ArchSceneDataInput | null {
    return this.sceneInput;
  }

  getSceneDims(): { W: number; H: number; D: number } {
    return { ...this.sceneDims };
  }

  getLookState(): ArchEngineLookState {
    return { ...this.lookState };
  }

  getSunPosition(): THREE.Vector3 {
    return this.sunLight.position.clone();
  }

  getSkyColors(): { top: string; mid: string; bot: string } {
    return {
      top: `#${(this.skyMaterial.uniforms.top.value as THREE.Color).getHexString()}`,
      mid: `#${(this.skyMaterial.uniforms.mid.value as THREE.Color).getHexString()}`,
      bot: `#${(this.skyMaterial.uniforms.bot.value as THREE.Color).getHexString()}`,
    };
  }

  getSkyMaterial(): THREE.ShaderMaterial {
    return this.skyMaterial;
  }

  getInstancingStats(): InstancingStats | null {
    return this.instancingStats;
  }

  isExactModeEffective(): boolean {
    if (this.sceneInput?.sheetRenderMode) return false;
    if (this.lookState.look === 'sketchup' || this.lookState.look === 'clay' || this.lookState.look === 'hand-rendered') {
      return false;
    }
    return this.lookState.look === 'exact' || this.cameraPreset === 'ortho' || this.lookState.forceExactColour;
  }

  isAoEffective(): boolean {
    if (this.sceneInput?.sheetRenderMode === 'pathtraced') return false;
    if (this.isExactModeEffective()) return false;
    if (this.lookState.look === 'sketchup' || this.lookState.look === 'hand-rendered') return false;
    return this.lookState.aoEnabled;
  }

  isBloomEffective(): boolean {
    if (this.isMobile || !this.bloomComposer || !this.bloomPass) return false;
    if (!this.lookState.bloomEnabled) return false;
    if (this.sceneInput?.sheetRenderMode === 'clay' || this.sceneInput?.sheetRenderMode === 'pathtraced') {
      return false;
    }
    if (this.lookState.look !== 'photoreal' || this.isExactModeEffective()) return false;
    return true;
  }

  markShadowsDirty(): void {
    this.renderer.shadowMap.needsUpdate = true;
    this.requestRender(4);
  }

  requestRender(frames = 4): void {
    this.needsRender = true;
    this.settleFramesRemaining = Math.max(this.settleFramesRemaining, frames);
  }

  setExternalRenderPaused(paused: boolean): void {
    this.externalRenderPaused = paused;
    if (!paused) this.requestRender(6);
  }

  // -------------------------------------------------------------------------
  // Scene Building (All 4 Sides + Parapets + All 296 Elements + Instancing)
  // -------------------------------------------------------------------------

  setSceneData(input: ArchSceneDataInput): void {
    this.sceneInput = input;

    let fenestra = true;
    let plants = true;
    let instancingEnabled = true;
    try {
      fenestra = window.localStorage.getItem('facade-fenestra') !== 'off';
      plants = window.localStorage.getItem('facade-plants') !== 'off';
      instancingEnabled = window.localStorage.getItem('facade-instancing') !== 'off';
    } catch {
      // storage unavailable: keep defaults on
    }

    const sig = buildDesignSignature(input, fenestra, plants);
    const needsRebuild =
      sig === null || sig !== this.lastSignature || this.content.children.length === 0;

    if (needsRebuild) {
      // Restore clean materials before tearing down geometry
      if (this.exactApplied) this.applyExactColour(false);
      if (this.suApplied) this.applySketchUpLook(false);
      if (this.studioCtrl.getMode() !== 'standard') {
        this.studioCtrl.restore(this.scene, this.renderer, this.skyMaterial, this.clouds);
      }

      disposeObjectTree(this.content);

      const built = buildFourSideFacadeScene({
        content: this.content,
        model: input.model,
        elements: input.elements,
        floorColors: input.floorColors,
        floorFinishes: input.floorFinishes,
        floorMaterials: input.floorMaterials,
        parapetStyle: input.parapetStyle,
        parapetColors: input.parapetColors,
        cornerSide: input.cornerSide,
        sideWidthsFeet: input.sideWidthsFeet,
        fenestra,
        plants,
        instancingEnabled,
        onBuildElement: buildElement,
      });

      this.sceneDims = { W: built.widthFt, H: built.heightFt, D: built.depthFt };
      this.ledMaterials = built.ledMaterials;
      this.instancingStats = built.stats;
      this.lastSignature = sig;

      this.publishQaHooks(built.stats, input.floorMaterials, fenestra, plants);
      this.fitShadowFrustum();

      const dimsKey = `${Math.round(built.widthFt * 12)}x${Math.round(built.heightFt * 12)}x${Math.round(built.depthFt * 12)}`;
      if (this.prevDimsKey !== '' && this.prevDimsKey !== dimsKey) {
        this.setCameraPreset(this.cameraPreset, true);
      } else if (this.prevDimsKey === '') {
        this.setCameraPreset(this.cameraPreset, true);
      }
      this.prevDimsKey = dimsKey;
    }

    // Re-apply active sheet visibility / look mode / lighting
    this.syncSheetSceneVisibility();
    this.reapplyActiveLook();
    this.markShadowsDirty();
  }

  // -------------------------------------------------------------------------
  // Look, Lighting, Sky & PMREM Control
  // -------------------------------------------------------------------------

  updateLookState(patch: Partial<ArchEngineLookState>): void {
    const prev = this.lookState;
    this.lookState = { ...this.lookState, ...patch };

    if (patch.aoMode && patch.aoMode !== prev.aoMode) {
      this.aoFailed = false;
      this.aoLoading = false;
      this.aoComposer?.setMode(patch.aoMode);
      this.container.dataset.aoMode = patch.aoMode;
    }

    const sunChanged =
      patch.timeOfDay !== undefined ||
      patch.sunAzimuthDeg !== undefined ||
      patch.syncRealSun !== undefined ||
      patch.sunSettings !== undefined;

    if (sunChanged) {
      this.pmremDirty = true;
    }

    this.reapplyActiveLook();
    this.updateCameraShift();
    this.markShadowsDirty();
  }

  private reapplyActiveLook(): void {
    const sheetMode = this.sceneInput?.sheetRenderMode ?? null;
    const effectiveLook: EngineLookMode =
      sheetMode === 'clay'
        ? 'clay'
        : sheetMode === 'photoreal' || sheetMode === 'pathtraced'
          ? 'photoreal'
          : this.lookState.look;

    // 1. Reset incompatible look modes cleanly
    if (effectiveLook !== 'sketchup' && this.suApplied) {
      this.applySketchUpLook(false);
    }
    if (!this.isExactModeEffective() && this.exactApplied) {
      this.applyExactColour(false);
    }
    const targetStudio: ThreeStudioMode =
      effectiveLook === 'clay'
        ? 'sketchup-clay'
        : effectiveLook === 'hand-rendered'
          ? 'hand-rendered-3d'
          : 'standard';

    if (targetStudio === 'standard' && this.studioCtrl.getMode() !== 'standard') {
      this.studioCtrl.restore(this.scene, this.renderer, this.skyMaterial, this.clouds);
    }

    // 2. Apply active look
    if (targetStudio !== 'standard' && this.sceneInput) {
      this.physicalSky.visible = false;
      this.skyDome.visible = true;
      this.studioCtrl.applyMode(targetStudio, {
        scene: this.scene,
        content: this.content,
        model: this.sceneInput.model,
        depthFeet: this.sceneDims.D,
        renderer: this.renderer,
        skyMaterial: this.skyMaterial,
        clouds: this.clouds,
        sunSettings: this.lookState.sunSettings,
      });
    } else if (effectiveLook === 'sketchup') {
      this.physicalSky.visible = false;
      this.skyDome.visible = true;
      this.applySketchUpLook(true);
    } else if (this.isExactModeEffective()) {
      this.physicalSky.visible = false;
      this.skyDome.visible = true;
      this.applyExactColour(true);
    } else {
      this.applyLightingAndEnvironment(false);
    }

    this.container.dataset.aoEnabled = this.lookState.aoEnabled ? 'on' : 'off';
    this.container.dataset.aoEffective = this.isAoEffective() ? 'on' : 'off';
    this.container.dataset.aoMode = this.lookState.aoMode;
    this.container.dataset.hdri = this.lookState.hdriEnabled ? 'on' : 'off';
    this.container.dataset.sheetRender = sheetMode ?? '';
    this.container.dataset.sheetCamera = sheetMode ? (this.sceneInput?.sheetCamera ?? 'ortho') : '';
    this.requestRender(6);
  }

  private computeSunVector(): {
    dir: THREE.Vector3;
    elevDeg: number;
    lightingMode: 'day' | 'golden-hour' | 'dusk';
  } {
    const { syncRealSun, sunSettings, timeOfDay, sunAzimuthDeg } = this.lookState;
    if (syncRealSun && sunSettings.realSunEnabled) {
      const real = realSunShadow(sunSettings);
      const dir = new THREE.Vector3(
        real.sunVector.x,
        Math.max(-0.08, real.sunVector.y),
        real.sunVector.z
      ).normalize();
      this.container.dataset.sunAzimuth = real.azimuthDeg.toFixed(1);
      this.container.dataset.sunAltitude = real.altitudeDeg.toFixed(1);
      return {
        dir,
        elevDeg: real.altitudeDeg,
        lightingMode: sunSettings.lightingMode,
      };
    }

    // Manual time-of-day scrubber: 6:00 AM -> 12:30 PM (62°) -> 7:00 PM (0°) -> 8:10 PM (-6°)
    const dayPhase = (timeOfDay - 6.0) / 13.0;
    const elevDeg = Math.sin(Math.max(-0.15, Math.min(1.15, dayPhase)) * Math.PI) * 62;
    const phi = THREE.MathUtils.degToRad(90 - elevDeg);
    const theta = THREE.MathUtils.degToRad(sunAzimuthDeg);
    const dir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
    const lightingMode: 'day' | 'golden-hour' | 'dusk' =
      elevDeg <= 4 ? 'dusk' : elevDeg <= 16 ? 'golden-hour' : 'day';
    return { dir, elevDeg, lightingMode };
  }

  private applyLightingAndEnvironment(forcePmrem: boolean): void {
    const { W, H, D } = this.sceneDims;
    const cx = W * 0.5;
    const cy = H * 0.42;
    const cz = D * 0.5;
    const { dir, elevDeg, lightingMode } = this.computeSunVector();

    const dist = Math.max(120, Math.max(W, H, D) * 3.4);
    this.sunLight.position.set(
      cx + dir.x * dist,
      Math.max(5, cy + dir.y * dist),
      cz + dir.z * dist
    );
    this.sunLight.target.position.set(cx, cy, cz);
    this.sunLight.target.updateMatrixWorld();
    this.container.dataset.sunPosition = this.sunLight.position
      .toArray()
      .map((v) => v.toFixed(1))
      .join(',');

    this.fillLight.position.set(cx - 50, 35, cz + 10);
    this.fillLight.target.position.set(cx, 12, cz);
    this.groundBounceLight.position.set(cx + 18, -22, cz + 46);
    this.groundBounceLight.target.position.set(cx, 16, cz);
    this.skyBounceLight.position.set(cx - 40, 48, cz - 42);
    this.skyBounceLight.target.position.set(cx, 12, cz);

    const warmFactor =
      lightingMode === 'golden-hour'
        ? 0.85
        : lightingMode === 'dusk'
          ? 0.45
          : Math.max(0, Math.min(1, (18 - elevDeg) / 16));
    const duskFactor =
      lightingMode === 'dusk'
        ? 0.92
        : Math.max(0, Math.min(1, (5 - elevDeg) / 10));

    // Update physical Preetham sky (both visible and PMREM probe)
    const applySkyUniforms = (skyObj: Sky) => {
      const u = skyObj.material.uniforms;
      const golden = Math.max(0, 1 - Math.abs(elevDeg - 9) / 15);
      u.turbidity.value = 2.6 + golden * 5.2;
      u.rayleigh.value = 1.3 + golden * 1.45;
      u.mieCoefficient.value = 0.0045 + golden * 0.004;
      u.mieDirectionalG.value = 0.82;
      u.sunPosition.value.copy(dir);
    };
    applySkyUniforms(this.physicalSky);
    applySkyUniforms(this.probeSky);

    const isOrthoSheet =
      Boolean(this.sceneInput?.sheetRenderMode) && this.sceneInput?.sheetCamera === 'ortho';
    this.physicalSky.visible = !isOrthoSheet && !this.isMobile;
    this.skyDome.visible = isOrthoSheet || this.isMobile;
    this.clouds.visible = !isOrthoSheet && duskFactor < 0.65;

    // Sync gradient sky uniforms too (for mobile fallback & RenderMode skyColors)
    const skyTop = new THREE.Color('#2F6FAE')
      .lerp(new THREE.Color('#3F5B8A'), warmFactor * 0.6)
      .lerp(new THREE.Color('#0E1B33'), duskFactor);
    const skyMid = new THREE.Color('#6FA8D8')
      .lerp(new THREE.Color('#E39A6C'), warmFactor * 0.7)
      .lerp(new THREE.Color('#1E2F4F'), duskFactor);
    const skyBot = new THREE.Color('#B9D2E6')
      .lerp(new THREE.Color('#F3C49B'), warmFactor * 0.8)
      .lerp(new THREE.Color('#2A3548'), duskFactor);
    this.skyMaterial.uniforms.top.value.copy(skyTop);
    this.skyMaterial.uniforms.mid.value.copy(skyMid);
    this.skyMaterial.uniforms.bot.value.copy(skyBot);

    // Photoreal tone mapping & balanced daylight/golden/dusk light rig
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.03, 1.16, duskFactor);

    const sunCol = new THREE.Color('#FFF3DF')
      .lerp(new THREE.Color('#FFB86C'), warmFactor)
      .lerp(new THREE.Color('#5A74A8'), duskFactor);
    this.sunLight.color.copy(sunCol);
    this.sunLight.intensity = THREE.MathUtils.lerp(3.2, 0.55, duskFactor);
    this.sunLight.shadow.radius = 2.6;

    this.hemiLight.color.set('#C9E1F8').lerp(new THREE.Color('#2B3C5E'), duskFactor);
    this.hemiLight.groundColor.set('#8D7E69').lerp(new THREE.Color('#1B2230'), duskFactor);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.76, 0.36, duskFactor);

    this.fillLight.color.set('#DCEAF8').lerp(new THREE.Color('#475B80'), duskFactor);
    this.fillLight.intensity = THREE.MathUtils.lerp(0.34, 0.16, duskFactor);
    this.groundBounceLight.intensity = THREE.MathUtils.lerp(0.1, 0.03, duskFactor);
    this.skyBounceLight.intensity = THREE.MathUtils.lerp(0.14, 0.08, duskFactor);

    const fogCol = new THREE.Color('#D8E4EE')
      .lerp(new THREE.Color('#E8C3A4'), warmFactor * 0.55)
      .lerp(new THREE.Color('#182336'), duskFactor);
    this.scene.background = fogCol.clone();
    this.scene.fog = new THREE.Fog(fogCol, 240, 560);

    // Bloom subtly strengthens at dusk so warm soffit LEDs & sconces glow naturally
    if (this.bloomPass) {
      this.bloomPass.strength = 0.2 + warmFactor * 0.12 + duskFactor * 0.28;
    }

    // Drive architectural LED intensity & Fenestra interior glow from time of day
    const ledIntensity = 1.45 + warmFactor * 2.1 + duskFactor * 3.6;
    for (const m of this.ledMaterials) {
      m.emissiveIntensity = ledIntensity;
    }
    this.fenestraWarmth = Math.max(warmFactor * 0.55, duskFactor);

    if (forcePmrem) this.pmremDirty = true;
    this.rebakeEnvironmentIfNeeded(performance.now(), true);
  }

  private rebakeEnvironmentIfNeeded(now: number, immediate = false): void {
    if (!this.pmremDirty) return;
    if (!immediate && now - this.lastPmremBake < 160) return;
    this.pmremDirty = false;
    this.lastPmremBake = now;

    if (!this.lookState.hdriEnabled) {
      this.scene.environment = this.roomEnvTex;
      this.scene.environmentIntensity = 0.3;
      this.container.dataset.envIntensity = '0.30';
      return;
    }

    const { dir, lightingMode } = this.computeSunVector();
    if (!this.isMobile && this.physicalSky.visible) {
      const prevRT = this.physicalEnvRT;
      this.physicalEnvRT = this.pmrem.fromScene(this.probeSkyScene, 0.035);
      this.scene.environment = this.physicalEnvRT.texture;
      this.scene.environmentIntensity = 0.72;
      prevRT?.dispose();
    } else {
      const { texture, stats } = createArchHdriEquirectTexture({
        sunDirection: { x: dir.x, y: dir.y, z: dir.z },
        width: this.isMobile ? 512 : 1024,
        lightingMode,
      });
      const envTex = this.pmrem.fromEquirectangular(texture).texture;
      texture.dispose();
      const prev = this.hdriEnvTex;
      this.hdriEnvTex = envTex;
      this.scene.environment = envTex;
      this.scene.environmentIntensity = 0.62;
      if (prev && prev !== envTex) prev.dispose();
      this.container.dataset.hdriWidth = String(stats.width);
    }
    this.container.dataset.envIntensity = this.scene.environmentIntensity.toFixed(2);
  }

  // -------------------------------------------------------------------------
  // Exact Colour & SketchUp Look Modes (Non-Destructive Material Swaps)
  // -------------------------------------------------------------------------

  private applyExactColour(enabled: boolean): void {
    if (enabled) {
      this.renderer.toneMapping = THREE.NoToneMapping;
      this.renderer.toneMappingExposure = 1;
      this.scene.environmentIntensity = 0;
      this.scene.background = new THREE.Color('#E9EEF3');
      this.scene.fog = new THREE.Fog('#E9EEF3', 400, 900);
      this.clouds.visible = false;
      this.skyMaterial.uniforms.top.value.set('#C7D6E4');
      this.skyMaterial.uniforms.mid.value.set('#E3EBF2');
      this.skyMaterial.uniforms.bot.value.set('#F2F5F8');

      const cache = new Map<string, THREE.Material>();
      const toBasic = (m: THREE.Material): THREE.Material => {
        if (!(m instanceof THREE.MeshStandardMaterial)) {
          if (m.userData.__fenestra) {
            return new THREE.MeshBasicMaterial({
              color: new THREE.Color('#B9CFE2'),
              side: THREE.DoubleSide,
              fog: false,
            });
          }
          return m;
        }
        const key = `${m.uuid}|${String(m.userData.__exactHex ?? '')}`;
        const hit = cache.get(key);
        if (hit) return hit;
        const isLeafCard = Boolean(m.userData.__leafCard && m.map);
        const basic = new THREE.MeshBasicMaterial({
          color: isLeafCard
            ? new THREE.Color('#FFFFFF')
            : m.userData.__exactHex
              ? new THREE.Color(m.userData.__exactHex as string)
              : m.color.clone(),
          map: isLeafCard ? m.map : null,
          alphaTest: isLeafCard ? m.alphaTest : 0,
          transparent: m.transparent,
          opacity: (m.userData.__exactOpacity as number | undefined) ?? m.opacity,
          side: m.side,
          fog: false,
          depthWrite: m.transparent ? m.depthWrite : true,
        });
        cache.set(key, basic);
        return basic;
      };

      this.content.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        if (mesh.userData.__exactOriginal === undefined) {
          mesh.userData.__exactOriginal = mesh.material;
          mesh.userData.__exactShadow = [mesh.castShadow, mesh.receiveShadow];
          mesh.material = Array.isArray(mesh.material)
            ? mesh.material.map(toBasic)
            : toBasic(mesh.material as THREE.Material);
        }
        mesh.castShadow = false;
        mesh.receiveShadow = false;
      });
      this.exactApplied = true;
    } else {
      this.content.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || mesh.userData.__exactOriginal === undefined) return;
        const basic = mesh.material as THREE.Material | THREE.Material[];
        mesh.material = mesh.userData.__exactOriginal as THREE.Material | THREE.Material[];
        const shadow = mesh.userData.__exactShadow as [boolean, boolean] | undefined;
        if (shadow) {
          mesh.castShadow = shadow[0];
          mesh.receiveShadow = shadow[1];
        }
        delete mesh.userData.__exactOriginal;
        delete mesh.userData.__exactShadow;
        (Array.isArray(basic) ? basic : [basic]).forEach((b) => {
          if (b instanceof THREE.MeshBasicMaterial) b.dispose();
        });
      });
      this.exactApplied = false;
    }
    this.markShadowsDirty();
  }

  private clearSketchUpOverlay(): void {
    if (this.suOverlay) {
      this.scene.remove(this.suOverlay);
      disposeObjectTree(this.suOverlay);
      this.suOverlay = null;
    }
    if (this.suSelectionBox) {
      this.scene.remove(this.suSelectionBox);
      this.suSelectionBox.geometry.dispose();
      (this.suSelectionBox.material as THREE.Material).dispose();
      this.suSelectionBox = null;
    }
  }

  private restoreSketchUpMaterials(): void {
    this.content.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.__suOriginal === undefined) return;
      const su = mesh.material as THREE.Material | THREE.Material[];
      mesh.material = mesh.userData.__suOriginal as THREE.Material | THREE.Material[];
      const shadow = mesh.userData.__suShadow as [boolean, boolean] | undefined;
      if (shadow) {
        mesh.castShadow = shadow[0];
        mesh.receiveShadow = shadow[1];
      }
      delete mesh.userData.__suOriginal;
      delete mesh.userData.__suShadow;
      (Array.isArray(su) ? su : [su]).forEach((m) => m.dispose());
    });
  }

  private applySketchUpLook(enabled: boolean): void {
    if (!enabled) {
      this.restoreSketchUpMaterials();
      this.clearSketchUpOverlay();
      this.suApplied = false;
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.08;
      this.controls.zoomToCursor = false;
      this.markShadowsDirty();
      return;
    }

    if (this.exactApplied) this.applyExactColour(false);
    this.restoreSketchUpMaterials();
    this.clearSketchUpOverlay();

    const style = this.lookState.suStyle;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.scene.environmentIntensity = 0.08;
    this.scene.background = new THREE.Color('#D7E6F2');
    this.scene.fog = new THREE.Fog('#D7E6F2', 260, 620);
    this.clouds.visible = false;
    this.skyMaterial.uniforms.top.value.set('#6FA8DC');
    this.skyMaterial.uniforms.mid.value.set('#C7DDF2');
    this.skyMaterial.uniforms.bot.value.set('#FFFFFF');

    this.sunLight.color.set('#FFFFFF');
    this.sunLight.intensity = 2.3;
    this.sunLight.shadow.radius = 1.0;
    this.hemiLight.color.set('#FFFFFF');
    this.hemiLight.groundColor.set('#B8B2A4');
    this.hemiLight.intensity = 0.85;
    this.fillLight.intensity = 0.12;
    this.controls.enableDamping = false;
    this.controls.zoomToCursor = true;

    const cache = new Map<string, THREE.Material>();
    const toSu = (m: THREE.Material): THREE.Material => {
      if (!(m instanceof THREE.MeshStandardMaterial)) {
        if (m.userData.__fenestra) {
          return new THREE.MeshStandardMaterial({
            color: style === 'hidden' || style === 'mono' ? '#FFFFFF' : '#B9CFE2',
            roughness: 1,
            metalness: 0,
            flatShading: true,
            side: THREE.DoubleSide,
            envMapIntensity: 0,
            polygonOffset: true,
            polygonOffsetFactor: 1,
            polygonOffsetUnits: 1,
          });
        }
        return m;
      }
      const key = `${m.uuid}|${style}`;
      const hit = cache.get(key);
      if (hit) return hit;
      const su = new THREE.MeshStandardMaterial({
        color:
          style === 'hidden' || style === 'mono'
            ? new THREE.Color('#FFFFFF')
            : m.color.clone(),
        map: style === 'textures' || m.userData.__leafCard ? m.map : null,
        alphaTest: m.userData.__leafCard ? m.alphaTest : 0,
        roughness: 1,
        metalness: 0,
        flatShading: true,
        transparent: style === 'hidden' ? false : m.transparent,
        opacity: style === 'hidden' ? 1 : m.opacity,
        side: style === 'mono' ? THREE.FrontSide : m.side,
        depthWrite: m.transparent && style !== 'hidden' ? m.depthWrite : true,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
        envMapIntensity: 0,
      });
      cache.set(key, su);
      return su;
    };

    this.content.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.userData.__suOriginal === undefined) {
        mesh.userData.__suOriginal = mesh.material;
        mesh.userData.__suShadow = [mesh.castShadow, mesh.receiveShadow];
      }
      const orig = mesh.userData.__suOriginal as THREE.Material | THREE.Material[];
      mesh.material = Array.isArray(orig) ? orig.map(toSu) : toSu(orig);
      if (mesh.name === 'SiteGround' && style !== 'hidden' && style !== 'mono') {
        (mesh.material as THREE.MeshStandardMaterial).color.set('#B9BDB9');
      }
      if (style === 'hidden') {
        mesh.castShadow = false;
        mesh.receiveShadow = false;
      }
    });

    // Single merged LineSegments draw call for crisp SketchUp hard edges
    const overlay = new THREE.Group();
    overlay.name = 'SketchUpLookOverlay';
    const edgeMat = new THREE.LineBasicMaterial({
      color: style === 'hidden' ? '#111111' : '#2B2B2B',
      transparent: true,
      opacity: 0.9,
    });
    const backMat = new THREE.MeshStandardMaterial({
      color: '#8093B8',
      roughness: 1,
      metalness: 0,
      flatShading: true,
      side: THREE.BackSide,
      envMapIntensity: 0,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });

    this.content.updateMatrixWorld(true);
    const edgeGeos: THREE.BufferGeometry[] = [];
    const backGeos: THREE.BufferGeometry[] = [];
    const edgeCache = new Map<string, THREE.EdgesGeometry>();

    this.content.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || mesh.name === 'SiteGround' || !mesh.geometry) return;
      const orig = (mesh.userData.__suOriginal ?? mesh.material) as THREE.Material | THREE.Material[];
      const isLeaf = Array.isArray(orig)
        ? orig.some((mm) => Boolean(mm.userData?.__leafCard))
        : Boolean(orig?.userData?.__leafCard);
      if (isLeaf) return;

      let baseEdge = edgeCache.get(mesh.geometry.uuid);
      if (!baseEdge) {
        try {
          baseEdge = new THREE.EdgesGeometry(mesh.geometry as THREE.BufferGeometry, 25);
          edgeCache.set(mesh.geometry.uuid, baseEdge);
        } catch {
          baseEdge = undefined;
        }
      }
      for (const world of meshWorldMatrices(mesh)) {
        if (baseEdge && baseEdge.attributes.position.count > 0) {
          const eg = baseEdge.clone();
          eg.applyMatrix4(world);
          edgeGeos.push(eg);
        }
        if (style === 'mono') {
          const bg = (mesh.geometry as THREE.BufferGeometry).clone();
          bg.applyMatrix4(world);
          backGeos.push(bg);
        }
      }
    });
    for (const cached of edgeCache.values()) cached.dispose();
    edgeCache.clear();

    if (edgeGeos.length > 0) {
      const merged = mergeGeometries(edgeGeos, false);
      edgeGeos.forEach((g) => g.dispose());
      if (merged) overlay.add(new THREE.LineSegments(merged, edgeMat));
    }
    if (backGeos.length > 0) {
      const mergedBack = mergeGeometries(backGeos, false);
      backGeos.forEach((g) => g.dispose());
      if (mergedBack) {
        const back = new THREE.Mesh(mergedBack, backMat);
        back.name = '__suBackface';
        overlay.add(back);
      }
    }

    // 5-ft ground grid, RGB origin axes & overall W / H dimensions
    const { W, H, D } = this.sceneDims;
    const gridSize = Math.ceil((Math.max(W, D) + 48) / 5) * 5;
    const grid = new THREE.GridHelper(gridSize, gridSize / 5, 0x9db3c8, 0xc3d2e0);
    grid.position.set(W / 2, 0.04, D / 2 + 8);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.35;
    overlay.add(grid);

    const origin = new THREE.Vector3(0, 0.06, D);
    const addAxis = (to: THREE.Vector3, color: string) => {
      overlay.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([origin, to]),
          new THREE.LineBasicMaterial({ color })
        )
      );
    };
    addAxis(new THREE.Vector3(W + 4, 0.06, D), '#D32F2F');
    addAxis(new THREE.Vector3(0, 0.06, D + 16), '#2E9E4F');
    addAxis(new THREE.Vector3(0, H + 3, D), '#2456C8');

    const m = this.sceneInput?.model;
    if (m) {
      const dimMat = new THREE.LineBasicMaterial({ color: '#333333' });
      const addDim = (pts: THREE.Vector3[]) =>
        overlay.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), dimMat));
      const dz = D + 5;
      addDim([new THREE.Vector3(0, 0.15, dz), new THREE.Vector3(W, 0.15, dz)]);
      addDim([new THREE.Vector3(-3, 0, dz), new THREE.Vector3(-3, H, dz)]);

      const makeDimLabel = (text: string, pos: THREE.Vector3) => {
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 128;
        const x = c.getContext('2d');
        if (!x) return;
        x.fillStyle = 'rgba(255,255,255,0.92)';
        x.beginPath();
        x.roundRect(56, 24, 400, 80, 18);
        x.fill();
        x.strokeStyle = '#333333';
        x.lineWidth = 3;
        x.stroke();
        x.fillStyle = '#222222';
        x.font = '600 44px system-ui, sans-serif';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText(text, 256, 66);
        const tex = new THREE.CanvasTexture(c);
        const spr = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: tex, depthTest: false })
        );
        spr.position.copy(pos);
        spr.scale.set(6.5, 1.625, 1);
        spr.renderOrder = 20;
        overlay.add(spr);
      };
      makeDimLabel(`${formatFeetToFeetInches(m.plotWidthFeet)} W`, new THREE.Vector3(W / 2, 1.6, dz));
      makeDimLabel(`${formatInches(m.totalHeightInches)} H`, new THREE.Vector3(-5.5, H / 2, dz));
    }

    this.scene.add(overlay);
    this.suOverlay = overlay;
    this.suApplied = true;
    this.markShadowsDirty();
  }

  /**
   * Suspends Exact / SketchUp / Clay / Hand-Rendered overrides so GLB, SKP,
   * and Path-Traced RenderMode always read clean original PBR materials.
   */
  suspendLookForCleanPbr(): CleanPbrRestoreToken {
    const token: CleanPbrRestoreToken = {
      wasExact: this.exactApplied,
      wasSu: this.suApplied,
      wasStudioMode: this.studioCtrl.getMode(),
      wasSkyVisible: this.physicalSky.visible,
    };
    if (token.wasStudioMode !== 'standard') {
      this.studioCtrl.restore(this.scene, this.renderer, this.skyMaterial, this.clouds);
    }
    if (token.wasExact) this.applyExactColour(false);
    if (token.wasSu) this.applySketchUpLook(false);
    return token;
  }

  restoreLookAfterCleanPbr(token: CleanPbrRestoreToken): void {
    this.physicalSky.visible = token.wasSkyVisible;
    if (token.wasSu) {
      this.applySketchUpLook(true);
    } else if (token.wasExact && this.isExactModeEffective()) {
      this.applyExactColour(true);
    } else if (token.wasStudioMode !== 'standard' && this.sceneInput) {
      this.studioCtrl.applyMode(token.wasStudioMode, {
        scene: this.scene,
        content: this.content,
        model: this.sceneInput.model,
        depthFeet: this.sceneDims.D,
        renderer: this.renderer,
        skyMaterial: this.skyMaterial,
        clouds: this.clouds,
        sunSettings: this.lookState.sunSettings,
      });
    } else {
      this.applyLightingAndEnvironment(false);
    }
    this.markShadowsDirty();
  }

  // -------------------------------------------------------------------------
  // Camera Presets, 2-Point Shift Lens, Studio Cameras & Zoom
  // -------------------------------------------------------------------------

  setCameraPreset(preset: ViewportCameraPreset, instant = false): void {
    this.cameraPreset = preset;
    const input = this.sceneInput;
    const { W, H, D } = this.sceneDims;
    const activeSide: FacadeSide = input?.activeSide ?? 'front';
    const cornerSide: 'left' | 'right' = input?.cornerSide ?? 'left';

    if (preset === 'ortho') {
      this.flyAnim = null;
      const aspect =
        this.container.clientHeight > 0
          ? this.container.clientWidth / this.container.clientHeight
          : 1;
      this.fitActiveOrthoCamera(aspect);
      this.orthoCamera.zoom = 1;
      this.orthoCamera.updateProjectionMatrix();

      let target: THREE.Vector3;
      if (activeSide === 'left') {
        target = new THREE.Vector3(0, H / 2, D / 2 + 3.5);
        this.orthoCamera.position.set(-14, H / 2, D / 2 + 3.5);
      } else if (activeSide === 'right') {
        target = new THREE.Vector3(W, H / 2, D / 2 + 3.5);
        this.orthoCamera.position.set(W + 14, H / 2, D / 2 + 3.5);
      } else if (activeSide === 'rear') {
        target = new THREE.Vector3(W / 2, H / 2, 0);
        this.orthoCamera.position.set(W / 2, H / 2, -14);
      } else {
        const yOff = input?.sheetRenderMode ? -0.9 : 0;
        target = new THREE.Vector3(W / 2, H / 2 + yOff, D);
        this.orthoCamera.position.set(W / 2, H / 2 + yOff, D + 14);
      }
      this.orthoCamera.lookAt(target);

      this.activeCamera = this.orthoCamera;
      if (this.bloomRenderPass) this.bloomRenderPass.camera = this.orthoCamera;
      this.controls.object = this.orthoCamera;
      this.controls.enableRotate = false;
      this.controls.minPolarAngle = 0;
      this.controls.maxPolarAngle = Math.PI;
      this.controls.target.copy(target);
      this.controls.update();

      this.reapplyActiveLook();
      this.emitHud();
      this.requestRender(4);
      return;
    }

    // Perspective presets
    this.activeCamera = this.perspectiveCamera;
    if (this.bloomRenderPass) this.bloomRenderPass.camera = this.perspectiveCamera;
    this.controls.object = this.perspectiveCamera;
    this.controls.enableRotate = true;
    this.controls.minPolarAngle = 0.08;
    this.controls.maxPolarAngle = 1.52;

    const cfg = CAMERA_CONFIGS[preset];
    this.perspectiveCamera.fov = cfg.fov;
    this.perspectiveCamera.updateProjectionMatrix();
    this.updateCameraShift();

    const sheetHero = Boolean(input?.sheetRenderMode) && (preset === 'corner' || preset === 'hero');
    const target = new THREE.Vector3(W * 0.5, H * (cfg.eyeLevel ? 0.39 : 0.45), D * 0.44);
    const radius = 0.5 * Math.hypot(W, H, D);
    const dist =
      (radius / Math.sin(THREE.MathUtils.degToRad(cfg.fov * 0.5))) *
      1.04 *
      (sheetHero ? 0.94 : cfg.distMul);
    if (preset === 'corner' || preset === 'hero') this.baseOrbitDist = dist;

    const azSign = cornerSide === 'right' ? -1 : 1;
    const rearOffset = activeSide === 'rear' ? Math.PI : 0;
    const azRad = rearOffset + THREE.MathUtils.degToRad((sheetHero ? -17 : cfg.az) * azSign);
    const elRad = THREE.MathUtils.degToRad(sheetHero ? 4 : cfg.el);

    const endPos = new THREE.Vector3(
      target.x + dist * Math.sin(azRad) * Math.cos(elRad),
      Math.max(5.5, target.y + dist * Math.sin(elRad)),
      target.z + dist * Math.cos(azRad) * Math.cos(elRad)
    );

    if (instant) {
      this.flyAnim = null;
      this.perspectiveCamera.position.copy(endPos);
      this.controls.target.copy(target);
      for (let i = 0; i < 30; i++) this.controls.update();
    } else {
      this.flyAnim = {
        startPos: this.perspectiveCamera.position.clone(),
        endPos,
        startTarget: this.controls.target.clone(),
        endTarget: target,
        t0: performance.now(),
        dur: 560,
      };
    }

    this.reapplyActiveLook();
    this.emitHud();
    this.requestRender(40);
  }

  applyStudioCameraPreset(camPreset: ArchCameraPreset): void {
    const input = this.sceneInput;
    if (!input) return;
    this.flyAnim = null;
    this.activeCamera = this.perspectiveCamera;
    if (this.bloomRenderPass) this.bloomRenderPass.camera = this.perspectiveCamera;
    this.controls.object = this.perspectiveCamera;
    this.controls.enableRotate = true;
    applyArchCameraPreset(
      this.perspectiveCamera,
      this.controls,
      camPreset,
      input.model,
      this.sceneDims.D,
      this.renderer.domElement.clientWidth,
      this.renderer.domElement.clientHeight,
      input.cornerSide
    );
    this.emitHud();
    this.requestRender(8);
  }

  zoomStep(direction: 1 | -1): void {
    this.flyAnim = null;
    if (this.activeCamera instanceof THREE.OrthographicCamera) {
      this.activeCamera.zoom = THREE.MathUtils.clamp(
        this.activeCamera.zoom * (direction > 0 ? 1.25 : 1 / 1.25),
        0.35,
        8
      );
      this.activeCamera.updateProjectionMatrix();
      this.controls.update();
    } else {
      const off = this.activeCamera.position.clone().sub(this.controls.target);
      const len = THREE.MathUtils.clamp(
        off.length() * (direction > 0 ? 1 / 1.25 : 1.25),
        10,
        300
      );
      off.setLength(len);
      this.activeCamera.position.copy(this.controls.target).add(off);
      this.controls.update();
    }
    this.emitHud();
    this.requestRender(6);
  }

  fitActiveOrthoCamera(aspect: number): void {
    const input = this.sceneInput;
    if (!input) return;
    const { W, D } = this.sceneDims;
    const side = input.activeSide;
    const sideW =
      side === 'front' || side === 'rear'
        ? W
        : (input.sideWidthsFeet?.[side] ?? D);
    fitOrthoFrustum(
      this.orthoCamera,
      side === 'front' || side === 'rear'
        ? input.model
        : sideModelFor(input.model, sideW + 7),
      aspect
    );
  }

  private updateCameraShift(): void {
    const w = Math.max(2, this.container.clientWidth);
    const h = Math.max(2, this.container.clientHeight);
    const isEyeLevel =
      this.cameraPreset === 'corner' ||
      this.cameraPreset === 'hero' ||
      this.cameraPreset === 'street' ||
      this.cameraPreset === 'front';

    if (
      this.activeCamera === this.perspectiveCamera &&
      this.lookState.twoPointPerspective &&
      isEyeLevel
    ) {
      this.perspectiveCamera.setViewOffset(w, h, 0, Math.round(h * -0.065), w, h);
    } else {
      this.perspectiveCamera.clearViewOffset();
    }
  }

  // -------------------------------------------------------------------------
  // Ortho Render Sheet Scene Filtering, Ground Line & Photoreal Backdrop
  // -------------------------------------------------------------------------

  syncSheetSceneVisibility(): void {
    const input = this.sceneInput;
    if (!input) return;
    const sheetMode = input.sheetRenderMode ?? null;
    const orthoSheet = Boolean(sheetMode) && (input.sheetCamera ?? 'ortho') === 'ortho';
    const activeSide = input.activeSide;

    const sideGroups: Record<FacadeSide, string> = {
      front: 'Front_Elevation',
      rear: 'Rear_Elevation',
      left: 'Left_Side_Elevation',
      right: 'Right_Side_Elevation',
    };

    this.content.traverse((o) => {
      if (Object.values(sideGroups).includes(o.name)) {
        o.visible = !orthoSheet || o.name === sideGroups[activeSide];
      }
      if (['Compound_Wall', 'Gate', 'Trees', 'Planters', 'Site_PlotOutline'].includes(o.name)) {
        o.visible = !orthoSheet && !(sheetMode === 'clay' && o.name === 'Trees');
      }
    });

    // Photoreal ortho backdrop bands (sky, compound, hedge, lawn, road)
    let bd = this.scene.getObjectByName('SheetBackdrop') as THREE.Group | undefined;
    const wantBackdrop =
      orthoSheet && (sheetMode === 'photoreal' || sheetMode === 'pathtraced') && activeSide === 'front';

    if (wantBackdrop && !bd) {
      const { W, D } = this.sceneDims;
      bd = new THREE.Group();
      bd.name = 'SheetBackdrop';
      const band = (y: number, hgt: number, color: string, z: number, rough = 0.95) => {
        const mesh = new THREE.Mesh(
          new THREE.PlaneGeometry(W + 90, hgt),
          new THREE.MeshStandardMaterial({ color, roughness: rough })
        );
        mesh.position.set(W / 2, y + hgt / 2, z);
        mesh.receiveShadow = true;
        bd!.add(mesh);
      };
      const sc = document.createElement('canvas');
      sc.width = 16;
      sc.height = 256;
      const sctx = sc.getContext('2d')!;
      const sg = sctx.createLinearGradient(0, 0, 0, 256);
      sg.addColorStop(0, '#2F7CD2');
      sg.addColorStop(0.5, '#6FADE6');
      sg.addColorStop(1, '#CDE7F8');
      sctx.fillStyle = sg;
      sctx.fillRect(0, 0, 16, 256);
      const skyTex = new THREE.CanvasTexture(sc);
      skyTex.colorSpace = THREE.SRGBColorSpace;
      const skyPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(W + 110, 70),
        new THREE.MeshBasicMaterial({ map: skyTex, fog: false })
      );
      skyPlane.position.set(W / 2, 17, -14);
      bd.add(skyPlane);

      band(0, 5.2, '#CFC9BC', -9);
      band(5.2, 0.35, '#B9B2A2', -9);
      band(0, 2.1, '#2F5C2A', -7.5);
      band(-0.9, 0.9, '#6FA653', D + 7);
      band(-1.7, 0.8, '#C9C2B2', D + 8);
      band(-4.6, 2.9, '#3C424B', D + 9, 0.98);
      band(-3.25, 0.14, '#E8E2D2', D + 9.1);
      this.scene.add(bd);
    }
    if (bd) bd.visible = wantBackdrop;

    // Ground datum line in Ortho Sheet
    let gl = this.scene.getObjectByName('SheetGroundLine') as THREE.Mesh | undefined;
    if (orthoSheet) {
      const { W, D } = this.sceneDims;
      const span = activeSide === 'left' || activeSide === 'right' ? D : W;
      if (!gl) {
        gl = new THREE.Mesh(
          new THREE.BoxGeometry(1, 0.14, 0.14),
          new THREE.MeshBasicMaterial({ color: sheetMode === 'clay' ? '#3A4048' : '#5B5348' })
        );
        gl.name = 'SheetGroundLine';
        this.scene.add(gl);
      }
      (gl.material as THREE.MeshBasicMaterial).color.set(
        sheetMode === 'clay' ? '#3A4048' : '#5B5348'
      );
      gl.scale.set(span + 14, 1, 1);
      gl.rotation.y = activeSide === 'left' || activeSide === 'right' ? Math.PI / 2 : 0;
      if (activeSide === 'left') gl.position.set(-2.4, 0.02, D / 2);
      else if (activeSide === 'right') gl.position.set(W + 2.4, 0.02, D / 2);
      else if (activeSide === 'rear') gl.position.set(W / 2, 0.02, -2.4);
      else gl.position.set(W / 2, 0.02, D + 2.4);
      gl.visible = true;
    } else if (gl) {
      gl.visible = false;
    }
  }

  getSheetExtraObjects(): THREE.Object3D[] {
    return ['SheetBackdrop', 'SheetGroundLine']
      .map((name) => this.scene.getObjectByName(name))
      .filter((o): o is THREE.Object3D => Boolean(o && o.visible));
  }

  // -------------------------------------------------------------------------
  // Rendering, Resize & Disposal
  // -------------------------------------------------------------------------

  /** Gemini patch: force an offscreen render resolution (4K snapshot), null restores container size. */
  setRenderResolutionOverride(width: number | null, height: number | null): void {
    this.renderResolutionOverride =
      width && height ? { width: Math.max(2, Math.round(width)), height: Math.max(2, Math.round(height)) } : null;
    if (this.renderResolutionOverride) {
      const { width: w, height: h } = this.renderResolutionOverride;
      this.renderer.setSize(w, h, false);
      this.aoComposer?.setSize(w, h);
      this.bloomComposer?.setSize(w, h);
      this.bloomPass?.setSize(w, h);
    }
  }

  resize(): void {
    if (this.disposed) return;
    const w = this.renderResolutionOverride?.width ?? Math.max(200, this.container.clientWidth);
    const h = this.renderResolutionOverride?.height ?? Math.max(200, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.aoComposer?.setSize(w, h);
    this.bloomComposer?.setSize(w, h);
    this.bloomPass?.setSize(w, h);
    this.perspectiveCamera.aspect = w / h;
    this.updateCameraShift();
    this.perspectiveCamera.updateProjectionMatrix();
    this.fitActiveOrthoCamera(w / h);
    this.requestRender(4);
  }

  /** Renders one immediate frame using the active quality pipeline (used by 4K capture & Studio PNG). */
  renderImmediate(): void {
    const cam = this.activeCamera;
    updateFenestraShared(cam, this.fenestraWarmth);
    this.renderer.shadowMap.needsUpdate = true;

    if (this.isAoEffective() && !this.aoFailed && this.aoComposer) {
      try {
        this.aoComposer.setCamera(cam);
        this.aoComposer.render(this.skyMaterial);
        return;
      } catch (err) {
        console.warn('[ArchStudioEngine] AO composer fallback to direct render:', err);
        this.aoFailed = true;
        this.aoComposer?.dispose();
        this.aoComposer = null;
      }
    }

    if (this.isBloomEffective() && this.bloomComposer && this.bloomRenderPass) {
      this.bloomRenderPass.camera = cam;
      this.bloomComposer.render();
      return;
    }

    this.renderer.render(this.scene, cam);
  }

  private ensureAoComposerLoaded(): void {
    if (this.aoComposer || this.aoLoading || this.aoFailed || this.disposed) return;
    this.aoLoading = true;
    import('../lib/archAoComposer')
      .then(({ ArchAoComposer }) => {
        if (this.disposed || this.aoComposer) return;
        this.aoComposer = new ArchAoComposer(
          this.renderer,
          this.scene,
          this.activeCamera,
          {
            mode: this.lookState.aoMode,
            halfRes: this.isMobile,
          }
        );
        this.aoComposer.setSize(
          Math.max(200, this.container.clientWidth),
          Math.max(200, this.container.clientHeight)
        );
        this.requestRender(4);
      })
      .catch((err) => {
        console.warn('[ArchStudioEngine] AO composer unavailable:', err);
        this.aoFailed = true;
      })
      .finally(() => {
        this.aoLoading = false;
      });
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);
      if (document.hidden || this.externalRenderPaused) return;

      // Advance camera fly-to animation
      if (this.flyAnim) {
        const raw = Math.min(1, (now - this.flyAnim.t0) / this.flyAnim.dur);
        const eased = 1 - Math.pow(1 - raw, 3);
        this.perspectiveCamera.position.lerpVectors(
          this.flyAnim.startPos,
          this.flyAnim.endPos,
          eased
        );
        this.controls.target.lerpVectors(
          this.flyAnim.startTarget,
          this.flyAnim.endTarget,
          eased
        );
        this.requestRender(4);
        if (raw >= 1) this.flyAnim = null;
      }

      if (this.pmremDirty) {
        this.rebakeEnvironmentIfNeeded(now, false);
        this.requestRender(2);
      }

      const controlsChanged = this.controls.update();
      if (controlsChanged) this.requestRender(2);

      // Skip GPU work entirely when static (0% idle GPU drain on Intel Arc laptops)
      if (!this.needsRender && this.settleFramesRemaining <= 0) return;

      if (this.settleFramesRemaining > 0) this.settleFramesRemaining -= 1;
      this.needsRender = false;

      if (this.isAoEffective() && !this.aoComposer && !this.aoFailed) {
        this.ensureAoComposerLoaded();
      }

      this.renderer.info.reset();
      this.renderImmediate();

      // Publish live draw-call & FPS telemetry
      const qa = window as unknown as {
        __facadeDrawCalls?: number;
        __facadeTriangles?: number;
      };
      qa.__facadeDrawCalls = this.renderer.info.render.calls;
      qa.__facadeTriangles = this.renderer.info.render.triangles;

      this.activeFrames += 1;
      if (now - this.fpsWindowStart >= 2000) {
        this.currentFps = Math.round((this.activeFrames * 1000) / (now - this.fpsWindowStart));
        this.activeFrames = 0;
        this.fpsWindowStart = now;

        // Adaptive mobile/thermal pixel ratio guard
        const pr = this.renderer.getPixelRatio();
        if (this.currentFps > 0 && this.currentFps < 22 && pr > 1) {
          this.renderer.setPixelRatio(Math.max(1, pr - 0.25));
          this.resize();
        } else if (this.currentFps > 55 && pr < this.maxPixelRatio) {
          this.renderer.setPixelRatio(Math.min(this.maxPixelRatio, pr + 0.25));
          this.resize();
        }
      }

      this.emitHud();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private emitHud(): void {
    const cam = this.activeCamera;
    const off = cam.position.clone().sub(this.controls.target);
    const len = Math.max(1, off.length());
    const az = (Math.atan2(off.x, off.z) * 180) / Math.PI;
    const el = (Math.asin(THREE.MathUtils.clamp(off.y / len, -1, 1)) * 180) / Math.PI;
    const zoom =
      cam instanceof THREE.OrthographicCamera
        ? cam.zoom
        : this.baseOrbitDist / len;

    const prev = this.lastHud;
    if (
      Math.abs(az - prev.az) >= 0.5 ||
      Math.abs(el - prev.el) >= 0.5 ||
      Math.abs(zoom - prev.zoom) >= 0.05 ||
      Math.abs(this.currentFps - prev.fps) >= 2
    ) {
      this.lastHud = { az, el, zoom, fps: this.currentFps };
      this.hudListener?.(this.lastHud);
    }
  }

  private fitShadowFrustum(): void {
    const { W, H, D } = this.sceneDims;
    const span = Math.max(26, Math.max(W, H, D) * 0.95 + 12);
    this.sunLight.shadow.camera.left = -span;
    this.sunLight.shadow.camera.right = span;
    this.sunLight.shadow.camera.top = span;
    this.sunLight.shadow.camera.bottom = -span;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = Math.max(320, span * 5);
    this.sunLight.shadow.camera.updateProjectionMatrix();
  }

  private buildCloudSprites(): { group: THREE.Group; texture: THREE.CanvasTexture } {
    const cloudCanvas = document.createElement('canvas');
    cloudCanvas.width = 256;
    cloudCanvas.height = 128;
    const cctx = cloudCanvas.getContext('2d');
    if (cctx) {
      const crnd = mulberry(4242);
      for (let i = 0; i < 24; i++) {
        const cxp = 34 + crnd() * 188;
        const cyp = 52 + crnd() * 30;
        const r = 16 + crnd() * 30;
        const grad = cctx.createRadialGradient(cxp, cyp, 0, cxp, cyp, r);
        grad.addColorStop(0, 'rgba(255,255,255,0.52)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        cctx.fillStyle = grad;
        cctx.beginPath();
        cctx.arc(cxp, cyp, r, 0, Math.PI * 2);
        cctx.fill();
      }
    }
    const texture = new THREE.CanvasTexture(cloudCanvas);
    const group = new THREE.Group();
    group.name = 'PremiumClouds';
    const rnd = mulberry(777);
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        opacity: 0.45 + rnd() * 0.28,
        depthWrite: false,
        fog: false,
      });
      mat.userData.__sharedSpriteTex = true;
      const spr = new THREE.Sprite(mat);
      const ang = rnd() * Math.PI * 2;
      const rad = 300 + rnd() * 90;
      spr.position.set(Math.cos(ang) * rad, 95 + rnd() * 110, Math.sin(ang) * rad);
      const sc = 90 + rnd() * 110;
      spr.scale.set(sc, sc * 0.42, 1);
      group.add(spr);
    }
    return { group, texture };
  }

  private publishQaHooks(
    stats: InstancingStats,
    floorMaterials: Record<number, FloorMaterialAssignment> | undefined,
    fenestra: boolean,
    plants: boolean
  ): void {
    const win = window as unknown as {
      __facadeInstancing?: InstancingStats;
      __facadeRaycast?: (
        origin: [number, number, number],
        dir: [number, number, number]
      ) => { name: string; distance: number }[];
    };
    win.__facadeInstancing = stats;
    win.__facadeRaycast = (origin, dir) => {
      const rc = new THREE.Raycaster(
        new THREE.Vector3(...origin),
        new THREE.Vector3(...dir).normalize(),
        0,
        400
      );
      return rc
        .intersectObject(this.content, true)
        .slice(0, 8)
        .map((hit) => ({
          name: hit.object.name || hit.object.parent?.name || '(unnamed)',
          distance: Math.round(hit.distance * 100) / 100,
        }));
    };

    let fenestraPanes = 0;
    let leafInstances = 0;
    let plantGroups = 0;
    this.content.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (
        mesh.isMesh &&
        !Array.isArray(mesh.material) &&
        (mesh.material as THREE.Material).userData.__fenestra
      ) {
        fenestraPanes += 1;
      }
      const im = o as THREE.InstancedMesh;
      if (im.isInstancedMesh && /Leaf|Frond|Bract/.test(im.name)) {
        leafInstances += im.count;
      }
      if (o.userData.plantStats) plantGroups += 1;
    });

    this.container.dataset.libraryMaterials = JSON.stringify(floorMaterials ?? {});
    this.container.dataset.instancing = stats.enabled ? 'on' : 'off';
    this.container.dataset.meshesBefore = String(stats.meshesBefore);
    this.container.dataset.meshesAfter = String(stats.meshesAfter);
    this.container.dataset.fenestra = fenestra ? 'on' : 'off';
    this.container.dataset.fenestraPanes = String(fenestraPanes);
    this.container.dataset.plants = plants ? 'on' : 'off';
    this.container.dataset.plantGroups = String(plantGroups);
    this.container.dataset.leafInstances = String(leafInstances);
  }

  /** Highlights a named SketchUp group when SketchUp Look is active. */
  selectSketchUpGroupAt(clientX: number, clientY: number): string | null {
    if (!this.suApplied) return null;
    const rect = this.container.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.activeCamera);
    const hits = ray
      .intersectObjects(this.content.children, true)
      .filter((h) => (h.object as THREE.Mesh).isMesh && h.object.name !== 'SiteGround');

    if (this.suSelectionBox) {
      this.scene.remove(this.suSelectionBox);
      this.suSelectionBox.geometry.dispose();
      (this.suSelectionBox.material as THREE.Material).dispose();
      this.suSelectionBox = null;
    }
    if (hits.length === 0) {
      this.requestRender(2);
      return null;
    }
    let node: THREE.Object3D | null = hits[0].object;
    let groupNode: THREE.Object3D = hits[0].object;
    while (node && node !== this.content) {
      if (
        node.name &&
        /^(Door|Window|Balcony|Railing|Cladding|Structure|Roof|Extra|GateCompound|Trees|Planters|Parapet|Floor|Site|Detail|Plinth|Terrace)_/.test(
          node.name
        )
      ) {
        groupNode = node;
        break;
      }
      node = node.parent;
    }
    const helper = new THREE.BoxHelper(groupNode, 0x1d6feb);
    (helper.material as THREE.Material).depthTest = false;
    helper.renderOrder = 30;
    this.scene.add(helper);
    this.suSelectionBox = helper;
    this.requestRender(2);
    return groupNode.name || hits[0].object.name || 'Element';
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    this.aoComposer?.dispose();
    this.aoComposer = null;
    this.bloomPass?.dispose();
    this.bloomComposer?.dispose();
    this.bloomComposer = null;

    this.studioCtrl.dispose(this.scene, this.renderer, this.skyMaterial, this.clouds);
    this.clearSketchUpOverlay();
    disposeObjectTree(this.content);
    disposeObjectTree(this.clouds);
    this.cloudTex.dispose();

    for (const name of ['SheetBackdrop', 'SheetGroundLine']) {
      const obj = this.scene.getObjectByName(name);
      if (obj) {
        this.scene.remove(obj);
        disposeObjectTree(obj);
      }
    }

    this.skyDome.geometry.dispose();
    this.skyMaterial.dispose();
    this.physicalSky.geometry.dispose();
    (this.physicalSky.material as THREE.Material).dispose();
    this.probeSky.geometry.dispose();
    (this.probeSky.material as THREE.Material).dispose();

    this.physicalEnvRT?.dispose();
    this.hdriEnvTex?.dispose();
    this.roomEnvTex?.dispose();
    this.pmrem.dispose();

    for (const light of [
      this.sunLight,
      this.hemiLight,
      this.fillLight,
      this.groundBounceLight,
      this.skyBounceLight,
    ]) {
      if (light instanceof THREE.DirectionalLight) {
        light.shadow.map?.dispose();
        light.target.parent?.remove(light.target);
      }
      light.dispose();
    }

    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}