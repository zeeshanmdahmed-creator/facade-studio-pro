/**
 * 3D Architectural Elevation Studio Modes for ThreeDPreview (Three.js 0.187)
 *
 * Tailored directly to Facade Studio Pro's ThreeDPreview scene graph:
 *  - 'sketchup-clay'    (Ref 1): Matte white-grey clay, crisp top-left sun shadows,
 *                                batched 18° ink edges (zero Z-fighting), pure white
 *                                sky dome & hidden clouds, 14° near-ortho front camera.
 *  - 'hand-rendered-3d' (Ref 2): Real PBR stone/teak/ACP preserved, desaturated
 *                                olive-sage botanicals, warm-black 20° graphite edges,
 *                                glowing soffit/sconce LEDs, cotton-paper sky dome,
 *                                28° eye-level 1-point elevation camera.
 *
 * All crease edges are merged into 2 draw calls via mergeGeometries so pan/orbit
 * stays fast on 16 GB Intel Arc integrated graphics, and restoring 'standard'
 * cleanly returns AgX tone mapping, sky dome, clouds, and original PBR materials.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ElevationModel } from './elevation';
import type { ArchSunSettings } from './archDepthEngine';
import { realSunShadow } from './archSunCalc';
import { meshWorldMatrices } from './archInstancing';

export type ThreeStudioMode = 'standard' | 'sketchup-clay' | 'hand-rendered-3d';

export type ArchCameraPreset = 'clay-ortho-front' | 'hand-1pt-front' | 'corner-3d';

const IN = 1 / 12; // inches -> feet

const RAILING_GLASS_RE =
  /railing|sidepanel|returnglass|cheekglass|frontglass|curvedglass|terraceglass|balconyglassrailing/i;
const FOLIAGE_NAME_RE =
  /plant|leaf|leaves|foliage|tree|shrub|bush|lawn|grass|agave|fern|hedge|tropical|vine|hangingcrown/i;
const SITE_GROUND_RE =
  /siteground|lawn|forecourt|path|sidewalk|street|road|curb|plotoutline/i;

interface SavedMeshState {
  material: THREE.Material | THREE.Material[];
  castShadow: boolean;
  receiveShadow: boolean;
}

interface SavedSceneState {
  background: THREE.Color | THREE.Texture | THREE.CubeTexture | null;
  environment: THREE.Texture | null;
  environmentIntensity: number;
  fog: THREE.Fog | THREE.FogExp2 | null;
  toneMapping?: THREE.ToneMapping;
  toneMappingExposure?: number;
  cloudsVisible?: boolean;
  skyTopHex?: number;
  skyMidHex?: number;
  skyBotHex?: number;
}

interface SavedLightState {
  light: THREE.Light;
  intensity: number;
  colorHex: number;
  position: THREE.Vector3;
  castShadow: boolean;
  shadowBias: number;
  shadowNormalBias: number;
}

export interface StudioApplyOptions {
  scene: THREE.Scene;
  content: THREE.Group;
  model: ElevationModel;
  /** Actual building depth in feet from buildingDepthFt(...) */
  depthFeet: number;
  renderer?: THREE.WebGLRenderer | null;
  skyMaterial?: THREE.ShaderMaterial | null;
  clouds?: THREE.Group | null;
  sunSettings?: ArchSunSettings;
  /** Edge crease threshold in degrees (default 18 for Clay, 20 for Hand-Rendered) */
  edgeThresholdDeg?: number;
}

function isSaturatedFoliageColor(color: THREE.Color | undefined): boolean {
  if (!color) return false;
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl);
  return hsl.h >= 0.19 && hsl.h <= 0.44 && hsl.s >= 0.24;
}

function desaturateFoliageColor(src: THREE.Color): THREE.Color {
  const hsl = { h: 0, s: 0, l: 0 };
  src.getHSL(hsl);
  const next = new THREE.Color();
  next.setHSL(
    Math.max(0.22, Math.min(0.32, hsl.h * 0.96)),
    Math.min(0.42, hsl.s * 0.85), // v17.82: was grey-green, match 2D foliage pop
    Math.max(0.32, Math.min(0.58, hsl.l * 0.94))
  );
  return next;
}

function isEmissiveLedMaterial(mat: THREE.MeshStandardMaterial): boolean {
  const hex = mat.color?.getHexString().toLowerCase() ?? '';
  const emHex = mat.emissive?.getHexString().toLowerCase() ?? '';
  return (
    hex === 'ffe9b0' ||
    hex === 'ffc766' ||
    hex === 'ffd9a0' ||
    emHex === 'ffb347' ||
    (mat.emissiveIntensity > 0.5 && emHex !== '000000')
  );
}

export class ArchThreeStudioController {
  private mode: ThreeStudioMode = 'standard';
  private savedMeshes = new Map<THREE.Mesh, SavedMeshState>();
  private savedScene: SavedSceneState | null = null;
  private savedLights: SavedLightState[] = [];
  private ownedMaterials: THREE.Material[] = [];
  private ownedGeometries: THREE.BufferGeometry[] = [];
  private edgeOverlay: THREE.Group | null = null;
  private studioLights: THREE.Light[] = [];

  public getMode(): ThreeStudioMode {
    return this.mode;
  }

  public restore(
    scene?: THREE.Scene | null,
    renderer?: THREE.WebGLRenderer | null,
    skyMaterial?: THREE.ShaderMaterial | null,
    clouds?: THREE.Group | null
  ): void {
    for (const [mesh, state] of this.savedMeshes.entries()) {
      mesh.material = state.material;
      mesh.castShadow = state.castShadow;
      mesh.receiveShadow = state.receiveShadow;
    }
    this.savedMeshes.clear();

    if (this.edgeOverlay) {
      this.edgeOverlay.parent?.remove(this.edgeOverlay);
      this.edgeOverlay = null;
    }

    for (const light of this.studioLights) {
      if (light instanceof THREE.DirectionalLight) {
        light.target.parent?.remove(light.target);
        light.shadow.map?.dispose();
      }
      light.parent?.remove(light);
      light.dispose();
    }
    this.studioLights = [];

    for (const saved of this.savedLights) {
      saved.light.intensity = saved.intensity;
      saved.light.color.setHex(saved.colorHex);
      saved.light.position.copy(saved.position);
      saved.light.castShadow = saved.castShadow;
      if (saved.light instanceof THREE.DirectionalLight) {
        saved.light.shadow.bias = saved.shadowBias;
        saved.light.shadow.normalBias = saved.shadowNormalBias;
      }
    }
    this.savedLights = [];

    if (this.savedScene) {
      if (scene) {
        scene.background = this.savedScene.background;
        scene.environment = this.savedScene.environment;
        scene.environmentIntensity = this.savedScene.environmentIntensity;
        scene.fog = this.savedScene.fog;
      }
      if (renderer && this.savedScene.toneMapping !== undefined) {
        renderer.toneMapping = this.savedScene.toneMapping;
        renderer.toneMappingExposure = this.savedScene.toneMappingExposure ?? 1.18;
      }
      if (clouds && this.savedScene.cloudsVisible !== undefined) {
        clouds.visible = this.savedScene.cloudsVisible;
      }
      if (skyMaterial && this.savedScene.skyTopHex !== undefined) {
        skyMaterial.uniforms.top.value.setHex(this.savedScene.skyTopHex);
        skyMaterial.uniforms.mid.value.setHex(this.savedScene.skyMidHex ?? 0x5fa8e4);
        skyMaterial.uniforms.bot.value.setHex(this.savedScene.skyBotHex ?? 0xdde3d0);
      }
    }
    this.savedScene = null;

    for (const mat of this.ownedMaterials) {
      mat.dispose();
    }
    this.ownedMaterials = [];

    for (const geo of this.ownedGeometries) {
      geo.dispose();
    }
    this.ownedGeometries = [];

    this.mode = 'standard';
  }

  public applyMode(nextMode: ThreeStudioMode, opts: StudioApplyOptions): void {
    const { scene, content, model, depthFeet, renderer, skyMaterial, clouds, sunSettings } = opts;
    this.restore(scene, renderer, skyMaterial, clouds);
    if (nextMode === 'standard') {
      return;
    }

    this.mode = nextMode;
    const isClay = nextMode === 'sketchup-clay';

    // 1. Snapshot original scene, sky dome, clouds, tone mapping & lights
    this.savedScene = {
      background: scene.background,
      environment: scene.environment,
      environmentIntensity: scene.environmentIntensity,
      fog: scene.fog,
      toneMapping: renderer?.toneMapping,
      toneMappingExposure: renderer?.toneMappingExposure,
      cloudsVisible: clouds?.visible,
      skyTopHex: skyMaterial?.uniforms?.top?.value?.getHex(),
      skyMidHex: skyMaterial?.uniforms?.mid?.value?.getHex(),
      skyBotHex: skyMaterial?.uniforms?.bot?.value?.getHex(),
    };

    scene.traverse((obj) => {
      if ((obj as THREE.Light).isLight) {
        const light = obj as THREE.Light;
        this.savedLights.push({
          light,
          intensity: light.intensity,
          colorHex: light.color.getHex(),
          position: light.position.clone(),
          castShadow: light.castShadow,
          shadowBias:
            light instanceof THREE.DirectionalLight ? light.shadow.bias : 0,
          shadowNormalBias:
            light instanceof THREE.DirectionalLight
              ? light.shadow.normalBias
              : 0,
        });
      }
    });

    // 2. Clean studio backdrop (must update skyMaterial & clouds because sky dome wraps scene)
    const backdropHex = isClay ? '#FFFFFF' : sunSettings?.lightingMode === 'dusk' ? '#232E45' : sunSettings?.lightingMode === 'golden-hour' ? '#F7E3C2' : '#F6F2E8';
    scene.background = new THREE.Color(backdropHex);
    scene.fog = null;
    scene.environmentIntensity = isClay ? 0.08 : sunSettings?.lightingMode === 'dusk' ? 0.2 : 0.46;

    if (clouds) {
      clouds.visible = false;
    }
    if (skyMaterial?.uniforms?.top && skyMaterial?.uniforms?.mid && skyMaterial?.uniforms?.bot) {
      skyMaterial.uniforms.top.value.set(isClay ? '#FFFFFF' : sunSettings?.lightingMode === 'dusk' ? '#141D30' : sunSettings?.lightingMode === 'golden-hour' ? '#EAB985' : '#F2EDE1');
      skyMaterial.uniforms.mid.value.set(backdropHex);
      skyMaterial.uniforms.bot.value.set(backdropHex);
    }

    if (renderer) {
      renderer.shadowMap.enabled = true;
      // three r187: PCFSoftShadowMap is deprecated (console warning);
      // PCFShadowMap is the supported soft-shadow type.
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.toneMapping = isClay
        ? THREE.NoToneMapping
        : THREE.NeutralToneMapping; // v17.82 colour-pop parity with 2D
      renderer.toneMappingExposure = isClay ? 1.0 : sunSettings?.lightingMode === 'dusk' ? 0.95 : sunSettings?.lightingMode === 'golden-hour' ? 1.18 : 1.14;
    }

    // 3. Mute original lights and add calibrated top-left architectural studio sun
    for (const entry of this.savedLights) {
      if (entry.light instanceof THREE.DirectionalLight) {
        entry.light.intensity = 0;
        entry.light.castShadow = false;
      } else if (
        entry.light instanceof THREE.HemisphereLight ||
        entry.light instanceof THREE.AmbientLight
      ) {
        entry.light.intensity = 0;
      }
    }

    const W = model.plotWidthInches * IN;
    const H = model.totalHeightInches * IN;
    const D = Math.max(12, depthFeet);
    const cx = W / 2;
    const cy = H * 0.48;
    const cz = D / 2;

    const sunAngle = ((sunSettings?.sunAngleDeg ?? 47) * Math.PI) / 180;
    const shadowMul = sunSettings?.shadowIntensity ?? 1;
    const sun = new THREE.DirectionalLight(
      isClay ? 0xffffff : sunSettings?.lightingMode === 'dusk' ? 0x9DB4D8 : sunSettings?.lightingMode === 'golden-hour' ? 0xffc98a : 0xfff4e4,
      (isClay ? 2.25 : 2.55) * (0.75 + shadowMul * 0.35) * (sunSettings?.lightingMode === 'dusk' ? 0.55 : 1)
    );
    // Real sun when enabled (same azimuth/altitude as 2D + live 3D);
    // legacy top-left raking sun synced with the manual angle otherwise.
    if (sunSettings?.realSunEnabled) {
      const real = realSunShadow(sunSettings);
      sun.position.set(
        cx + real.sunVector.x * 150,
        Math.max(6, cy + real.sunVector.y * 150),
        cz + real.sunVector.z * 150
      );
    } else {
      sun.position.set(
        cx - Math.cos(sunAngle) * W * 1.9,
        H * 0.6 + Math.sin(sunAngle) * (H * 1.7 + 22),
        cz + Math.max(44, D * 1.9)
      );
    }
    sun.target.position.set(cx, cy, cz);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = isClay ? 1.0 : 2.2;
    const span = Math.max(W, H, D) * 1.2;
    sun.shadow.camera.left = -span;
    sun.shadow.camera.right = span;
    sun.shadow.camera.top = span;
    sun.shadow.camera.bottom = -span;
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = span * 6;
    sun.shadow.bias = -0.00045;
    sun.shadow.normalBias = 0.035;
    scene.add(sun);
    scene.add(sun.target);
    this.studioLights.push(sun);

    const fill = new THREE.HemisphereLight(
      isClay ? 0xf4f6f9 : sunSettings?.lightingMode === 'dusk' ? 0x455b84 : sunSettings?.lightingMode === 'golden-hour' ? 0xffe4be : 0xfbf7ef,
      isClay ? 0xc0c6cf : sunSettings?.lightingMode === 'dusk' ? 0x1b2230 : sunSettings?.lightingMode === 'golden-hour' ? 0x876c54 : 0xb3a796,
      isClay ? 0.94 : sunSettings?.lightingMode === 'dusk' ? 0.42 : sunSettings?.lightingMode === 'golden-hour' ? 0.78 : 0.86
    );
    scene.add(fill);
    this.studioLights.push(fill);

    // 4. Shared studio materials (polygonOffset eliminates Z-fighting with ink lines)
    const clayAlabaster = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.94,
      metalness: 0,
      flatShading: true,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      envMapIntensity: 0,
    });
    const clayRecess = new THREE.MeshStandardMaterial({
      color: '#E6E9EE',
      roughness: 0.95,
      metalness: 0,
      flatShading: true,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      envMapIntensity: 0,
    });
    const clayGround = new THREE.MeshStandardMaterial({
      color: '#F4F5F7',
      roughness: 0.98,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      envMapIntensity: 0,
    });
    const clayWindowGlass = new THREE.MeshStandardMaterial({
      color: '#AEB6C0',
      roughness: 0.22,
      metalness: 0,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      envMapIntensity: 0,
    });
    const clayRailingGlass = new THREE.MeshStandardMaterial({
      color: '#CFD6DF',
      roughness: 0.16,
      metalness: 0,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      envMapIntensity: 0,
    });
    const clayFoliage = new THREE.MeshStandardMaterial({
      color: '#D2D6DC',
      roughness: 0.96,
      metalness: 0,
      flatShading: true,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      envMapIntensity: 0,
    });
    const ledGlowMat = new THREE.MeshStandardMaterial({
      color: '#FFFDF5',
      emissive: new THREE.Color('#FFE2A8'),
      emissiveIntensity: 1.75,
      roughness: 0.35,
      metalness: 0,
    });

    const primaryInkMat = new THREE.LineBasicMaterial({
      color: isClay ? '#2C2F34' : '#2B2722',
      transparent: true,
      opacity: isClay ? 0.82 : 0.68,
    });
    const fineInkMat = new THREE.LineBasicMaterial({
      color: isClay ? '#5B616B' : '#4E473E',
      transparent: true,
      opacity: isClay ? 0.45 : 0.4,
    });

    this.ownedMaterials.push(
      clayAlabaster,
      clayRecess,
      clayGround,
      clayWindowGlass,
      clayRailingGlass,
      clayFoliage,
      ledGlowMat,
      primaryInkMat,
      fineInkMat
    );

    const thresholdDeg = opts.edgeThresholdDeg ?? (isClay ? 18 : 20);
    const primaryEdgeGeos: THREE.BufferGeometry[] = [];
    const fineEdgeGeos: THREE.BufferGeometry[] = [];
    const matCloneCache = new Map<string, THREE.Material>();
    const edgeGeoCache = new Map<string, THREE.EdgesGeometry>();

    content.updateMatrixWorld(true);

    content.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;

      const origMat = mesh.material;
      this.savedMeshes.set(mesh, {
        material: origMat,
        castShadow: mesh.castShadow,
        receiveShadow: mesh.receiveShadow,
      });

      const meshName = mesh.name || '';
      const parentName = mesh.parent?.name || '';
      const fullTag = `${parentName} ${meshName}`;
      const isGround = SITE_GROUND_RE.test(fullTag);
      const isRailingGlass = RAILING_GLASS_RE.test(fullTag);
      const isNamedFoliage = FOLIAGE_NAME_RE.test(fullTag);

      const convertMaterial = (m: THREE.Material): THREE.Material => {
        // Stage 10 fenestra shader: clay glass pane; hand-rendered keeps
        // the live interior shader (cloning would freeze its uniforms).
        if (m.userData.__fenestra) {
          return isClay ? clayWindowGlass : m;
        }
        const std = m as THREE.MeshStandardMaterial;
        const isTransparentGlass = Boolean(std.transparent && std.opacity < 0.99);
        const isLed = isEmissiveLedMaterial(std);
        const isFoliage = isNamedFoliage || isSaturatedFoliageColor(std.color);

        if (isClay) {
          // Leaf cards: keep alpha silhouette, greyed (else grey rectangles).
          if (std.userData.__leafCard && std.map) {
            const key = `clay-leaf|${std.uuid}`;
            const hit = matCloneCache.get(key);
            if (hit) return hit;
            const clayLeaf = new THREE.MeshStandardMaterial({
              color: '#8E959E',
              map: std.map,
              alphaTest: std.alphaTest,
              side: THREE.DoubleSide,
              roughness: 0.96,
              metalness: 0,
              polygonOffset: true,
              polygonOffsetFactor: 1,
              polygonOffsetUnits: 1,
              envMapIntensity: 0,
            });
            matCloneCache.set(key, clayLeaf);
            this.ownedMaterials.push(clayLeaf);
            return clayLeaf;
          }
          if (isGround) return clayGround;
          if (isTransparentGlass) {
            return isRailingGlass ? clayRailingGlass : clayWindowGlass;
          }
          if (isFoliage) return clayFoliage;
          if (std.color) {
            const lum =
              0.299 * std.color.r + 0.587 * std.color.g + 0.114 * std.color.b;
            if (lum < 0.24) return clayRecess;
          }
          return clayAlabaster;
        }

        // 'hand-rendered-3d': preserve real PBR textures, refine matte paper feel & botanicals
        if (isLed) return ledGlowMat;
        const cacheKey = `${m.uuid}|${isFoliage ? 'f' : 'n'}|${isRailingGlass ? 'r' : 's'}|${isGround ? 'g' : 'b'}`;
        const cached = matCloneCache.get(cacheKey);
        if (cached) return cached;

        const cloned = m.clone() as THREE.MeshStandardMaterial;
        cloned.polygonOffset = true;
        cloned.polygonOffsetFactor = 1;
        cloned.polygonOffsetUnits = 1;

        if (isGround && cloned.color) {
          // Soften bright green site ground into muted warm stone/sage paper wash
          if (isSaturatedFoliageColor(cloned.color)) {
            cloned.color.copy(desaturateFoliageColor(cloned.color));
          }
          cloned.roughness = 0.98;
        } else if (!isTransparentGlass) {
          if (typeof cloned.roughness === 'number') {
            cloned.roughness = Math.max(0.76, cloned.roughness);
          }
          if (typeof cloned.metalness === 'number') {
            cloned.metalness = Math.min(0.14, cloned.metalness);
          }
          if (isFoliage && cloned.color) {
            cloned.color.copy(desaturateFoliageColor(cloned.color));
          }
        } else if (isRailingGlass) {
          cloned.opacity = Math.min(cloned.opacity, 0.32);
        }

        matCloneCache.set(cacheKey, cloned);
        this.ownedMaterials.push(cloned);
        return cloned;
      };

      mesh.material = Array.isArray(origMat)
        ? origMat.map(convertMaterial)
        : convertMaterial(origMat);

      if (isGround) {
        mesh.castShadow = false;
        mesh.receiveShadow = true;
      } else {
        mesh.castShadow = !isRailingGlass;
        mesh.receiveShadow = true;
      }

      const isLeafCard = Array.isArray(origMat)
        ? origMat.some((m) => Boolean(m.userData?.__leafCard))
        : Boolean((origMat as THREE.Material)?.userData?.__leafCard);
      if (!isGround && !isNamedFoliage && !isLeafCard && mesh.geometry) {
        const edgeKey = `${mesh.geometry.uuid}|${thresholdDeg}`;
        let baseEdge = edgeGeoCache.get(edgeKey);
        if (!baseEdge) {
          try { baseEdge = new THREE.EdgesGeometry(mesh.geometry, thresholdDeg); edgeGeoCache.set(edgeKey, baseEdge); }
          catch { baseEdge = undefined; }
        }
        if (baseEdge && baseEdge.attributes.position.count > 0) {
          for (const world of meshWorldMatrices(mesh)) {
            const eg = baseEdge.clone(); eg.applyMatrix4(world);
            if (isRailingGlass) fineEdgeGeos.push(eg); else primaryEdgeGeos.push(eg);
          }
        }
      }
    });

    for (const cachedEdge of edgeGeoCache.values()) cachedEdge.dispose();
    edgeGeoCache.clear();

    // 5. Build single batched edge overlay group (2 draw calls total)
    const overlay = new THREE.Group();
    overlay.name = '__archStudioInkEdges';
    if (primaryEdgeGeos.length > 0) {
      const mergedPrimary = mergeGeometries(primaryEdgeGeos, false);
      primaryEdgeGeos.forEach((g) => g.dispose());
      if (mergedPrimary) {
        this.ownedGeometries.push(mergedPrimary);
        const lines = new THREE.LineSegments(mergedPrimary, primaryInkMat);
        lines.renderOrder = 2;
        overlay.add(lines);
      }
    }
    if (fineEdgeGeos.length > 0) {
      const mergedFine = mergeGeometries(fineEdgeGeos, false);
      fineEdgeGeos.forEach((g) => g.dispose());
      if (mergedFine) {
        this.ownedGeometries.push(mergedFine);
        const lines = new THREE.LineSegments(mergedFine, fineInkMat);
        lines.renderOrder = 2;
        overlay.add(lines);
      }
    }
    scene.add(overlay);
    this.edgeOverlay = overlay;
  }

  public dispose(
    scene?: THREE.Scene | null,
    renderer?: THREE.WebGLRenderer | null,
    skyMaterial?: THREE.ShaderMaterial | null,
    clouds?: THREE.Group | null
  ): void {
    this.restore(scene, renderer, skyMaterial, clouds);
  }
}

// ---------------------------------------------------------------------------
// 2D-Aligned Architectural Elevation Camera Calculator
// ---------------------------------------------------------------------------

export interface ComputedStudioCamera {
  fov: number;
  position: THREE.Vector3;
  target: THREE.Vector3;
}

export function computeArchElevationCamera(
  preset: ArchCameraPreset,
  model: ElevationModel,
  depthFeet: number,
  viewportAspect: number,
  cornerSide: 'left' | 'right' = 'left',
  extraRoofFeet = 4.5
): ComputedStudioCamera {
  const safeAspect =
    Number.isFinite(viewportAspect) && viewportAspect > 0.2
      ? viewportAspect
      : 16 / 9;

  const W = model.plotWidthInches * IN;
  // Frame interval: headroom above the parapet (pergola / trees / parapet
  // motifs live above totalHeight) plus ground clearance below the GF
  // plinth, so neither end is clipped by the viewport edge or overlays.
  const headroomFt = Math.max(extraRoofFeet, model.totalHeightInches * IN * 0.11);
  const groundFt = 2.5;
  const H = model.totalHeightInches * IN + headroomFt + groundFt;
  const frameMidY = (model.totalHeightInches * IN + headroomFt - groundFt) / 2;
  const D = Math.max(12, depthFeet);

  if (preset === 'corner-3d') {
    const fov = 42;
    const target = new THREE.Vector3(W / 2, frameMidY, D * 0.4);
    const r = 0.5 * Math.sqrt(W * W + H * H + D * D);
    const dist = (r / Math.sin(THREE.MathUtils.degToRad(fov / 2))) * 1.14;
    const azSign = cornerSide === 'right' ? -1 : 1;
    const az = THREE.MathUtils.degToRad(-32 * azSign);
    const el = THREE.MathUtils.degToRad(9);
    return {
      fov,
      target,
      position: new THREE.Vector3(
        target.x + dist * Math.sin(az) * Math.cos(el),
        target.y + dist * Math.sin(el),
        target.z + dist * Math.cos(az) * Math.cos(el)
      ),
    };
  }

  const isClayOrtho = preset === 'clay-ortho-front';
  const fov = isClayOrtho ? 14 : 28;
  const padding = isClayOrtho ? 1.16 : 1.24;

  const tanHalfV = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const tanHalfH = tanHalfV * safeAspect;
  const distV = (H * 0.5 * padding) / tanHalfV;
  const distH = (W * 0.5 * padding) / tanHalfH;
  const dist = Math.max(distV, distH) + D * 0.58;

  const target = new THREE.Vector3(W / 2, frameMidY, D * 0.42);

  // Reference 1: low architectural eye-line with straight verticals;
  // Reference 2: human-scale 1-point perspective revealing garage & soffits.
  const eyeY = isClayOrtho
    ? target.y
    : Math.max(6.5, Math.min(10.5, (H - headroomFt - groundFt) * 0.3));

  return {
    fov,
    target,
    position: new THREE.Vector3(target.x, eyeY, target.z + dist),
  };
}

/**
 * Applies a studio elevation camera to ThreeDPreview's PerspectiveCamera and
 * OrbitControls, switching out of Orthographic mode cleanly when needed.
 */
export function applyArchCameraPreset(
  camera: THREE.PerspectiveCamera,
  controls: {
    object: THREE.Camera;
    target: THREE.Vector3;
    enableRotate: boolean;
    minPolarAngle: number;
    maxPolarAngle: number;
    update: () => void;
  },
  preset: ArchCameraPreset,
  model: ElevationModel,
  depthFeet: number,
  viewportWidth: number,
  viewportHeight: number,
  cornerSide: 'left' | 'right' = 'left'
): void {
  const aspect = viewportHeight > 0 ? viewportWidth / viewportHeight : 16 / 9;
  const next = computeArchElevationCamera(
    preset,
    model,
    depthFeet,
    aspect,
    cornerSide
  );
  camera.fov = next.fov;
  camera.aspect = aspect;
  camera.position.copy(next.position);
  camera.lookAt(next.target);
  // Lens-shift the building UP into the usable band (top toolbar is
  // slimmer than the bottom control panels): a positive view-offset Y
  // moves the scene up on screen. The old clear/negative shift pushed
  // the GF down behind the bottom panels.
  if (viewportWidth > 0 && viewportHeight > 0) {
    camera.setViewOffset(
      viewportWidth,
      viewportHeight,
      0,
      Math.round(viewportHeight * 0.035),
      viewportWidth,
      viewportHeight
    );
  } else {
    camera.clearViewOffset();
  }
  camera.updateProjectionMatrix();

  controls.object = camera;
  controls.enableRotate = true;
  controls.minPolarAngle = 0.08;
  controls.maxPolarAngle = 1.52;
  controls.target.copy(next.target);
  clearOrbitResidual(controls);
  controls.update();
  clearOrbitResidual(controls);
}

/** Zero OrbitControls' private damping residual (spherical delta, pan
 *  offset, dolly scale) so a camera preset lands exactly on its framing
 *  instead of drifting after arrival. No-op on controls-like objects
 *  without those fields. */
export function clearOrbitResidual(controls: unknown): void {
  const c = controls as {
    _sphericalDelta?: { set: (x: number, y: number, z: number) => void };
    _panOffset?: { set: (x: number, y: number, z: number) => void };
    _scale?: number;
  } | null | undefined;
  if (!c) return;
  c._sphericalDelta?.set(0, 0, 0);
  c._panOffset?.set(0, 0, 0);
  if (typeof c._scale === 'number') c._scale = 1;
}

export function applyTwoPointLensShift(camera: THREE.PerspectiveCamera, viewportWidth: number, viewportHeight: number, verticalShiftRatio = 0.05): void {
  if (viewportWidth <= 0 || viewportHeight <= 0) return;
  camera.setViewOffset(viewportWidth, viewportHeight, 0, Math.round(viewportHeight * verticalShiftRatio), viewportWidth, viewportHeight);
  camera.updateProjectionMatrix();
}
export function clearTwoPointLensShift(camera: THREE.PerspectiveCamera): void {
  camera.clearViewOffset();
  camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------------------
// High-Res Studio PNG Export (with optional Ref-2 Archival Border & Title Block)
// ---------------------------------------------------------------------------

export interface ArchStudioExportOptions {
  webglCanvas: HTMLCanvasElement;
  mode: ThreeStudioMode;
  fileBase: string;
  renderNow?: () => void;
  includeTitleBlock?: boolean;
  projectName?: string;
  authorName?: string;
}

export function exportArchStudioPng({
  webglCanvas,
  mode,
  fileBase,
  renderNow,
  includeTitleBlock = mode === 'hand-rendered-3d',
  projectName = 'Contemporary Facade',
  authorName = 'A. Architect',
}: ArchStudioExportOptions): void {
  renderNow?.();

  const w = webglCanvas.width;
  const h = webglCanvas.height;
  if (w <= 0 || h <= 0) return;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = mode === 'sketchup-clay' ? '#FFFFFF' : '#F6F2E8';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(webglCanvas, 0, 0, w, h);

  if (mode === 'hand-rendered-3d') {
    const pad = Math.round(Math.min(w, h) * 0.025);
    ctx.strokeStyle = 'rgba(43, 39, 34, 0.72)';
    ctx.lineWidth = Math.max(1.5, w * 0.0014);
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

    if (includeTitleBlock) {
      const boxW = Math.round(Math.max(260, w * 0.24));
      const boxH = Math.round(boxW * 0.28);
      const bx = w - pad - boxW - Math.round(pad * 0.5);
      const by = h - pad - boxH - Math.round(pad * 0.5);
      const rowH = boxH / 3;

      ctx.fillStyle = 'rgba(246, 242, 232, 0.96)';
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = '#2B2722';
      ctx.lineWidth = Math.max(1.2, w * 0.0012);
      ctx.strokeRect(bx, by, boxW, boxH);

      ctx.beginPath();
      ctx.moveTo(bx, by + rowH);
      ctx.lineTo(bx + boxW, by + rowH);
      ctx.moveTo(bx, by + rowH * 2);
      ctx.lineTo(bx + boxW, by + rowH * 2);
      ctx.stroke();

      const fontSize = Math.round(Math.max(12, rowH * 0.44));
      const dateStr = new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });

      ctx.fillStyle = '#2B2722';
      ctx.textBaseline = 'middle';
      const rows: Array<[string, string]> = [
        ['PROJECT: ', projectName],
        ['DATE: ', dateStr],
        ['DRAWN BY: ', authorName],
      ];
      rows.forEach(([k, v], i) => {
        const ty = by + rowH * (i + 0.52);
        ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(k, bx + 10, ty);
        const kw = ctx.measureText(k).width;
        ctx.font = `400 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(v, bx + 10 + kw, ty, boxW - kw - 18);
      });
    }
  }

  out.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileBase}-${mode}.png`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  }, 'image/png');
}
