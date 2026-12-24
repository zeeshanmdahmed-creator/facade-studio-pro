/**
 * Stage 2 — N8AO depth for the real-3D preview + Ortho Render Sheet.
 * Stage 9 — GTAO as a selectable alternative AO engine (same pipeline,
 * same colour contract, toggle in Look menu / Render Sheet).
 *
 * Pipeline (pmndrs `postprocessing`, Zlib; `n8ao`, CC0-1.0):
 *   RenderPass -> N8AOPostPass | GTAO effect -> SMAA -> Output (below)
 *
 * GTAO (ground-truth ambient occlusion, Jimenez et al. horizon-angle
 * integration) is implemented here as a compact pmndrs Effect reading
 * the composer's depth texture, following the algorithm of three.js'
 * MIT GTAOShader (three is already bundled/licensed; this is an
 * adaptation to the pmndrs pipeline, not three's GTAOPass, whose
 * composer is incompatible with pmndrs). Normals are reconstructed
 * from depth (smallest-gradient taps), slices are rotated per-pixel
 * with interleaved gradient noise, and the same 1.2 ft radius as N8AO
 * is used so the two engines can be compared like-for-like. GTAO has
 * no temporal accumulation/denoise pass here — N8AO remains the
 * default; GTAO tends to give cleaner horizon silhouettes in deep
 * recesses, N8AO smoother flat walls.
 *
 * Scene units are FEET, so aoRadius is in feet: 1.2 ft sits inside the
 * 0.8–1.5 ft band that reads as contact depth in slab soffits, balcony
 * recesses and window reveals without washing whole walls grey.
 * Phones run the AO at half resolution (depth-aware upsample) with the
 * Performance sample preset; desktop runs full-res Medium.
 *
 * Colour contract — the composer must not change the established look:
 * rendering into a render target makes three.js skip tone mapping and
 * output colour-space conversion for every material, so the Output
 * effect re-applies exactly the renderer's current tone mapping
 * (AgX 1.18 photoreal / none clay) in linear space and the final
 * EffectPass encodes sRGB on its way to screen, matching direct render.
 *
 * Two scene elements are NOT tone mapped by direct render and would
 * shift under that Output pass, so they are pre-compensated for the
 * duration of the composer render and restored immediately after:
 *  - scene.background / fog colour: direct render writes the sRGB hex
 *    verbatim; the composer would AgX + encode it. We substitute the
 *    linear colour whose AgX + sRGB round-trip lands back on the hex,
 *    so the sheet background stays exactly #CFE0EE (unchanged).
 *  - the gradient sky dome (raw ShaderMaterial): direct render writes
 *    its linear uniform values as bytes; we substitute uniforms whose
 *    round-trip lands back on those same byte values.
 * Everything else (PBR, sprites, lines, backdrop planes) is tone
 * mapped by direct render and by the Output pass identically.
 */
import * as THREE from 'three';
import {
  BlendFunction,
  Effect,
  EffectAttribute,
  EffectComposer,
  EffectPass,
  Pass,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import type { ArchAoMode } from './archRenderPrefs';

export type { ArchAoMode };

/** AO radius in feet (scene units). Keep inside 0.8–1.5. */
export const AO_RADIUS_FEET = 0.65; // v17.21 was 1.2: AO swallowed recessed fenestra panes
/** pow(ao, intensity): 3 = clear recess depth, not a grey wash. */
export const AO_INTENSITY = 1.6; // v17.21 was pow-3, windows read near-black
/** GTAO horizon thickness in feet: samples farther than this behind the
 *  surface plane do not raise the horizon (avoids haloing across rooms). */
export const GTAO_THICKNESS_FEET = 1.5;
/** GTAO visibility exponent. GTAO already integrates the visible arc,
 *  so this is gentler than N8AO's pow-3; tuned to a similar recess
 *  depth on Opt B (see qa-stage9). */
export const GTAO_SCALE = 1.1;

/**
 * GTAO effect (Stage 9). Reads depth via the pmndrs DEPTH attribute
 * (`readDepth`, `cameraNear/Far`, `PERSPECTIVE_CAMERA` are provided by
 * EffectMaterial); projection matrices are own uniforms refreshed per
 * frame so ortho zoom / camera swaps stay exact. Sky/background pixels
 * (depth = 1) pass through untouched — backdrop colours unchanged.
 */
class ArchGtaoEffect extends Effect {
  constructor(halfRes: boolean) {
    super(
      'ArchGtaoEffect',
      /* glsl */ `
        uniform mat4 archProj;
        uniform mat4 archInvProj;
        uniform float archRadius;
        uniform float archThickness;
        uniform float archScale;

        vec3 archViewPos(const in vec2 uv) {
          float d = readDepth(uv);
          vec4 clip = vec4(vec3(uv, d) * 2.0 - 1.0, 1.0);
          vec4 view = archInvProj * clip;
          return view.xyz / view.w;
        }

        vec3 archNormalFromDepth(const in vec2 uv, const in vec3 center) {
          vec2 t = texelSize;
          float c0 = readDepth(uv);
          float l1 = readDepth(uv - vec2(t.x, 0.0));
          float r1 = readDepth(uv + vec2(t.x, 0.0));
          float b1 = readDepth(uv - vec2(0.0, t.y));
          float t1 = readDepth(uv + vec2(0.0, t.y));
          vec3 dpdx = abs(l1 - c0) < abs(r1 - c0)
            ? center - archViewPos(uv - vec2(t.x, 0.0))
            : archViewPos(uv + vec2(t.x, 0.0)) - center;
          vec3 dpdy = abs(b1 - c0) < abs(t1 - c0)
            ? center - archViewPos(uv - vec2(0.0, t.y))
            : archViewPos(uv + vec2(0.0, t.y)) - center;
          vec3 n = cross(dpdx, dpdy);
          float len = length(n);
          return len > 1e-8 ? n / len : vec3(0.0, 0.0, 1.0);
        }

        void mainImage(
          const in vec4 inputColor,
          const in vec2 uv,
          const in float depth,
          out vec4 outputColor
        ) {
          if (depth >= 0.99999) {
            outputColor = inputColor;
            return;
          }
          vec3 viewPos = archViewPos(uv);
          vec3 viewNormal = archNormalFromDepth(uv, viewPos);
          #ifdef PERSPECTIVE_CAMERA
            vec3 viewDir = normalize(-viewPos);
          #else
            vec3 viewDir = vec3(0.0, 0.0, 1.0);
          #endif
          if (dot(viewNormal, viewDir) < 0.0) viewNormal = -viewNormal;

          // Interleaved gradient noise: rotates slices + jitters step
          // distance per pixel so banding breaks up without a denoise pass.
          float ign = fract(
            52.9829189 *
              fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))
          );
          float sliceRotation = ign * 3.14159265;
          float stepJitter = 0.5 + 0.5 * ign;

          float ao = 0.0;
          for (int i = 0; i < ARCH_DIRECTIONS; i++) {
            float angle =
              sliceRotation + float(i) / float(ARCH_DIRECTIONS) * 3.14159265;
            vec3 sampleDir = vec3(cos(angle), sin(angle), 0.0);
            vec3 sliceBitangent = normalize(cross(sampleDir, viewDir));
            vec3 sliceTangent = cross(sliceBitangent, viewDir);
            vec3 projected =
              viewNormal - sliceBitangent * dot(viewNormal, sliceBitangent);
            float projLen = length(projected);
            if (projLen < 1e-5) {
              ao += 1.0;
              continue;
            }
            vec3 normalInSlice = projected / projLen;
            vec3 tangentToNormal = cross(normalInSlice, sliceBitangent);
            vec2 cosHorizons = vec2(
              dot(viewDir, tangentToNormal),
              dot(viewDir, -tangentToNormal)
            );

            for (int j = 0; j < ARCH_STEPS; j++) {
              float dist =
                archRadius *
                stepJitter *
                (float(j + 1) / float(ARCH_STEPS));
              float falloff = 2.0 / float(j + 2);
              for (int side = 0; side < 2; side++) {
                float signSide = side == 0 ? 1.0 : -1.0;
                vec3 sampleViewPos =
                  viewPos + sampleDir * (dist * signSide);
                vec4 sampleClip = archProj * vec4(sampleViewPos, 1.0);
                vec2 sampleUv = sampleClip.xy / sampleClip.w * 0.5 + 0.5;
                if (
                  sampleUv.x < 0.0 || sampleUv.x > 1.0 ||
                  sampleUv.y < 0.0 || sampleUv.y > 1.0
                ) {
                  continue;
                }
                float sampleDepth = readDepth(sampleUv);
                if (sampleDepth >= 0.99999) continue;
                vec3 scenePos = archViewPos(sampleUv);
                vec3 viewDelta = scenePos - viewPos;
                float deltaLen = length(viewDelta);
                if (deltaLen < 1e-5) continue;
                if (abs(viewDelta.z) < archThickness) {
                  float sampleCos = dot(viewDir, viewDelta / deltaLen);
                  if (side == 0) {
                    cosHorizons.x +=
                      max(0.0, (sampleCos - cosHorizons.x) * falloff);
                  } else {
                    cosHorizons.y +=
                      max(0.0, (sampleCos - cosHorizons.y) * falloff);
                  }
                }
              }
            }

            cosHorizons = clamp(cosHorizons, -1.0, 1.0);
            vec2 sinHorizons = sqrt(max(vec2(0.0), 1.0 - cosHorizons * cosHorizons));
            float nx = dot(normalInSlice, sliceTangent);
            float ny = dot(normalInSlice, viewDir);
            float nxb =
              0.5 *
              (acos(cosHorizons.y) - acos(cosHorizons.x) +
                sinHorizons.x * cosHorizons.x -
                sinHorizons.y * cosHorizons.y);
            float nyb =
              0.5 *
              (2.0 - cosHorizons.x * cosHorizons.x -
                cosHorizons.y * cosHorizons.y);
            ao += clamp(nx * nxb + ny * nyb, 0.0, 1.0);
          }

          ao = clamp(ao / float(ARCH_DIRECTIONS), 0.0, 1.0);
          ao = pow(ao, archScale);
          outputColor = vec4(inputColor.rgb * ao, inputColor.a);
        }
      `,
      {
        blendFunction: BlendFunction.SRC,
        attributes: EffectAttribute.CONVOLUTION | EffectAttribute.DEPTH,
        defines: new Map<string, string>([
          // Phones: 4 slices x 5 steps x 2 sides = 40 depth taps.
          // Desktop: 6 x 6 x 2 = 72 taps, still one fullscreen pass;
          // more slices = less IGN speckle without a denoise pass.
          ['ARCH_DIRECTIONS', halfRes ? '4' : '6'],
          ['ARCH_STEPS', halfRes ? '5' : '6'],
        ]),
        uniforms: new Map<string, THREE.Uniform>([
          ['archProj', new THREE.Uniform(new THREE.Matrix4())],
          ['archInvProj', new THREE.Uniform(new THREE.Matrix4())],
          ['archRadius', new THREE.Uniform(AO_RADIUS_FEET)],
          ['archThickness', new THREE.Uniform(GTAO_THICKNESS_FEET)],
          ['archScale', new THREE.Uniform(GTAO_SCALE)],
        ]),
      }
    );
  }

  setCameraMatrices(camera: THREE.Camera): void {
    (this.uniforms.get('archProj')!.value as THREE.Matrix4).copy(
      camera.projectionMatrix
    );
    (this.uniforms.get('archInvProj')!.value as THREE.Matrix4).copy(
      camera.projectionMatrixInverse
    );
  }
}

/**
 * Output effect: applies the renderer's tone mapping in linear space.
 * sRGB encoding is left to the final EffectPass (ENCODE_OUTPUT +
 * colorspace_fragment), exactly as direct-to-canvas render does.
 * Own implementation on top of three.js' MIT tonemapping chunk.
 */
class ArchOutputEffect extends Effect {
  constructor() {
    super(
      'ArchOutputEffect',
      /* glsl */ `
        #include <tonemapping_pars_fragment>
        uniform float archToneMode; // 0 none, 1 AgX, 2 linear, 3 ACES
        void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
          vec3 c = inputColor.rgb;
          if (archToneMode > 2.5) {
            c = ACESFilmicToneMapping(c);
          } else if (archToneMode > 1.5) {
            c = LinearToneMapping(c);
          } else if (archToneMode > 0.5) {
            c = AgXToneMapping(c);
          }
          outputColor = vec4(c, inputColor.a);
        }
      `,
      {
        blendFunction: BlendFunction.SRC,
        uniforms: new Map<string, THREE.Uniform>([
          ['archToneMode', new THREE.Uniform(1)],
          // tonemapping_pars_fragment declares toneMappingExposure;
          // three.js refreshes it on material refresh only, so we own
          // the value here and update it every frame.
          ['toneMappingExposure', new THREE.Uniform(1.18)],
        ]),
      }
    );
  }

  setToneMapping(mode: THREE.ToneMapping, exposure: number): void {
    const toneMode =
      mode === THREE.AgXToneMapping
        ? 1
        : mode === THREE.LinearToneMapping
          ? 2
          : mode === THREE.ACESFilmicToneMapping
            ? 3
            : 0;
    this.uniforms.get('archToneMode')!.value = toneMode;
    this.uniforms.get('toneMappingExposure')!.value = exposure;
  }
}

/* ------------------------------------------------------------------ */
/* AgX forward + inverse (for background/sky pre-compensation only).   */
/* Standard AgX matrices; three.js is MIT.                             */
/* ------------------------------------------------------------------ */

type Vec3 = [number, number, number];
// Column-major, matching GLSL mat3(col0, col1, col2).
const SRGB_TO_REC2020: Vec3[] = [
  [0.6274, 0.0691, 0.0164],
  [0.3293, 0.9195, 0.088],
  [0.0433, 0.0113, 0.8956],
];
const REC2020_TO_SRGB: Vec3[] = [
  [1.6605, -0.1246, -0.0182],
  [-0.5876, 1.1329, -0.1006],
  [-0.0728, -0.0083, 1.1187],
];
const AGX_INSET: Vec3[] = [
  [0.856627153315983, 0.137318972929847, 0.11189821299995],
  [0.0951212405381588, 0.761241990602591, 0.0767994186031903],
  [0.0482516061458583, 0.101439036467562, 0.811302368396859],
];
const AGX_OUTSET: Vec3[] = [
  [1.1271005818144368, -0.1413297634984383, -0.14132976349843826],
  [-0.11060664309660323, 1.157823702216272, -0.11060664309660294],
  [-0.016493938717834573, -0.016493938717834257, 1.2519364065950405],
];

function matVec(m: Vec3[], v: Vec3): Vec3 {
  return [
    m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2],
    m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2],
    m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2],
  ];
}

function agxContrast(x: number): number {
  const x2 = x * x;
  const x4 = x2 * x2;
  return (
    15.5 * x4 * x2 -
    40.14 * x4 * x +
    31.96 * x4 -
    6.868 * x2 * x +
    0.4298 * x2 +
    0.1191 * x -
    0.00232
  );
}

function agxForward(color: Vec3, exposure: number): Vec3 {
  let c: Vec3 = [color[0] * exposure, color[1] * exposure, color[2] * exposure];
  c = matVec(SRGB_TO_REC2020, c);
  c = matVec(AGX_INSET, c);
  c = c.map((v) => {
    const logged = Math.log2(Math.max(v, 1e-10));
    const norm = (logged + 12.47393) / (4.026069 + 12.47393);
    return agxContrast(Math.min(1, Math.max(0, norm)));
  }) as Vec3;
  c = matVec(AGX_OUTSET, c);
  c = c.map((v) => Math.pow(Math.max(0, v), 2.2)) as Vec3;
  c = matVec(REC2020_TO_SRGB, c);
  return c.map((v) => Math.min(1, Math.max(0, v))) as Vec3;
}

const srgbDecode = (v: number): number =>
  v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);

/**
 * Solve agxForward(x, exposure) = y by damped multiplicative iteration.
 * y is a linear-space target; x may exceed 1 (HDR) for pale colours.
 */
function agxInverse(y: Vec3, exposure: number): Vec3 {
  const x: Vec3 = [Math.max(y[0], 1e-6), Math.max(y[1], 1e-6), Math.max(y[2], 1e-6)];
  for (let i = 0; i < 80; i++) {
    const f = agxForward(x, exposure);
    let done = true;
    for (let ch = 0; ch < 3; ch++) {
      const ratio = y[ch] / Math.max(f[ch], 1e-9);
      if (Math.abs(ratio - 1) > 0.001) done = false;
      x[ch] *= Math.pow(ratio, 0.7);
    }
    if (done) break;
  }
  return x;
}

const compensationCache = new Map<string, Vec3>();

/**
 * Linear colour to write into the HDR buffer so that, after the Output
 * pass tone maps and the final pass sRGB-encodes, the pixel equals
 * `targetSrgb` (0..1 per channel, the byte values direct render shows).
 */
function compensatedLinear(
  targetSrgb: Vec3,
  mode: THREE.ToneMapping,
  exposure: number
): Vec3 {
  const key = `${targetSrgb.map((v) => v.toFixed(5)).join(',')}|${mode}|${exposure}`;
  const cached = compensationCache.get(key);
  if (cached) return cached;
  const y: Vec3 = [
    srgbDecode(targetSrgb[0]),
    srgbDecode(targetSrgb[1]),
    srgbDecode(targetSrgb[2]),
  ];
  let result: Vec3;
  if (mode === THREE.AgXToneMapping) {
    result = agxInverse(y, exposure);
  } else if (mode === THREE.LinearToneMapping) {
    result = [y[0] / exposure, y[1] / exposure, y[2] / exposure];
  } else {
    // No tone mapping: pass-through + sRGB encode already lands on the
    // target when the buffer holds its linear value.
    result = y;
  }
  compensationCache.set(key, result);
  return result;
}

/* ------------------------------------------------------------------ */

export interface ArchAoComposerOptions {
  /** Half-resolution AO + Performance preset (phones). */
  halfRes: boolean;
  /** AO engine: N8AO (default) or GTAO (Stage 9 option). */
  mode?: ArchAoMode;
}

export class ArchAoComposer {
  private composer: EffectComposer;
  private renderPass: RenderPass;
  private aoPass: Pass;
  private gtaoEffect: ArchGtaoEffect | null = null;
  private smaaPass: EffectPass;
  private outputPass: EffectPass;
  private outputEffect: ArchOutputEffect;
  private camera: THREE.Camera;
  private readonly halfRes: boolean;
  private mode: ArchAoMode;
  private width = 512;
  private height = 512;
  private disposed = false;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    camera: THREE.Camera,
    options: ArchAoComposerOptions
  ) {
    this.camera = camera;
    this.halfRes = options.halfRes;
    this.mode = options.mode ?? 'n8ao';
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.width = Math.max(2, size.x);
    this.height = Math.max(2, size.y);

    this.composer = new EffectComposer(renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: 0, // SMAA below; MSAA + depth texture is unreliable on phones
    });
    this.renderPass = new RenderPass(scene, camera);
    this.aoPass = this.createAoPass(camera);
    this.smaaPass = new EffectPass(
      camera,
      new SMAAEffect({
        preset: this.halfRes ? SMAAPreset.LOW : SMAAPreset.MEDIUM,
      })
    );
    this.outputEffect = new ArchOutputEffect();
    this.outputPass = new EffectPass(camera, this.outputEffect);

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.aoPass);
    this.composer.addPass(this.smaaPass);
    this.composer.addPass(this.outputPass);
  }

  getMode(): ArchAoMode {
    return this.mode;
  }

  /** Swap the AO engine in place (Render -> AO -> SMAA -> Output order
   *  and the colour contract are unchanged either way). */
  setMode(mode: ArchAoMode): void {
    if (this.disposed || mode === this.mode) return;
    this.mode = mode;
    const index = this.composer.passes.indexOf(this.aoPass);
    this.composer.removePass(this.aoPass);
    this.aoPass.dispose();
    this.aoPass = this.createAoPass(this.camera);
    this.composer.addPass(this.aoPass, index >= 0 ? index : 1);
    this.aoPass.setSize(this.width, this.height);
  }

  private createAoPass(camera: THREE.Camera): Pass {
    if (this.mode === 'gtao') {
      this.gtaoEffect = new ArchGtaoEffect(this.halfRes);
      this.gtaoEffect.setCameraMatrices(camera);
      return new EffectPass(camera, this.gtaoEffect);
    }
    this.gtaoEffect = null;
    const pass = new N8AOPostPass(this.scene, camera, this.width, this.height);
    // Configure before quality preset; setQualityMode leaves halfRes,
    // radius and intensity alone.
    pass.configuration.halfRes = this.halfRes;
    pass.configuration.aoRadius = AO_RADIUS_FEET;
    pass.configuration.intensity = AO_INTENSITY;
    pass.configuration.distanceFalloff = 1.0;
    pass.configuration.screenSpaceRadius = false;
    pass.configuration.colorMultiply = true;
    pass.configuration.neuralDenoise = false;
    // Refine over frames while the camera holds still (sheet + preview
    // are static scenes; accumulation auto-disables while orbiting).
    // Without it flat walls speckle at these sample counts.
    pass.configuration.accumulate = true;
    pass.setQualityMode(this.halfRes ? 'Performance' : 'Medium');
    return pass;
  }

  /**
   * The preview swaps perspective <-> orthographic cameras. N8AO bakes
   * the ortho/perspective depth reconstruction into its shaders, so a
   * camera-type change rebuilds the AO pass in place; a same-type swap
   * just repoints the passes.
   */
  setCamera(camera: THREE.Camera): void {
    if (this.disposed || camera === this.camera) return;
    const wasOrtho = (this.camera as THREE.OrthographicCamera).isOrthographicCamera === true;
    const isOrtho = (camera as THREE.OrthographicCamera).isOrthographicCamera === true;
    this.camera = camera;
    this.renderPass.mainCamera = camera;
    this.smaaPass.mainCamera = camera;
    this.outputPass.mainCamera = camera;
    if (wasOrtho !== isOrtho) {
      // Both engines bake ortho/perspective depth reconstruction into
      // their shaders (N8AO pass / GTAO PERSPECTIVE_CAMERA define).
      const index = this.composer.passes.indexOf(this.aoPass);
      this.composer.removePass(this.aoPass);
      this.aoPass.dispose();
      this.aoPass = this.createAoPass(camera);
      this.composer.addPass(this.aoPass, index >= 0 ? index : 1);
      this.aoPass.setSize(this.width, this.height);
    } else if (this.aoPass instanceof EffectPass) {
      this.aoPass.mainCamera = camera;
    } else {
      (this.aoPass as N8AOPostPass).camera = camera;
    }
  }

  /** CSS-pixel size; matches renderer.setSize(w, h, false) call sites. */
  setSize(width: number, height: number): void {
    if (this.disposed) return;
    this.composer.setSize(width, height, false);
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.width = Math.max(2, size.x);
    this.height = Math.max(2, size.y);
  }

  /**
   * Render one frame through RenderPass -> AO (N8AO|GTAO) -> SMAA -> Output.
   * `skyMaterial` is the gradient dome whose uniforms need the same
   * pre-compensation as the background (see header). Both are restored
   * before returning, so direct renders (4K capture, exports) and any
   * code reading scene state see untouched values.
   */
  render(skyMaterial: THREE.ShaderMaterial | null): void {
    if (this.disposed) return;
    const { renderer, scene } = this;
    const mode = renderer.toneMapping;
    const exposure = renderer.toneMappingExposure;
    this.outputEffect.setToneMapping(mode, exposure);
    // GTAO projection uniforms track ortho zoom / frustum refits.
    this.gtaoEffect?.setCameraMatrices(this.camera);

    const background =
      scene.background instanceof THREE.Color ? scene.background : null;
    const fog = scene.fog;
    const skyUniforms = skyMaterial?.uniforms;
    const skyKeys = ['top', 'mid', 'bot'] as const;

    const savedBackground = background?.clone() ?? null;
    const savedFog = fog?.color.clone() ?? null;
    const savedSky = skyUniforms
      ? skyKeys.map((k) => (skyUniforms[k]?.value as THREE.Color)?.clone())
      : null;

    try {
      if (background && savedBackground) {
        // Direct render shows the sRGB hex; background colour components
        // are linear, so recover the hex first.
        const srgb = savedBackground.clone().convertLinearToSRGB();
        const c = compensatedLinear([srgb.r, srgb.g, srgb.b], mode, exposure);
        background.setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace);
      }
      if (fog && savedFog) {
        const srgb = savedFog.clone().convertLinearToSRGB();
        const c = compensatedLinear([srgb.r, srgb.g, srgb.b], mode, exposure);
        fog.color.setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace);
      }
      if (skyUniforms && savedSky) {
        // Direct render writes the linear uniform values as bytes, so
        // those component values ARE the target sRGB pixel.
        skyKeys.forEach((k, i) => {
          const uniform = skyUniforms[k];
          const saved = savedSky[i];
          if (!uniform || !saved) return;
          const c = compensatedLinear([saved.r, saved.g, saved.b], mode, exposure);
          (uniform.value as THREE.Color).setRGB(
            c[0],
            c[1],
            c[2],
            THREE.LinearSRGBColorSpace
          );
        });
      }
      this.composer.render();
    } finally {
      if (background && savedBackground) background.copy(savedBackground);
      if (fog && savedFog) fog.color.copy(savedFog);
      if (skyUniforms && savedSky) {
        skyKeys.forEach((k, i) => {
          const uniform = skyUniforms[k];
          const saved = savedSky[i];
          if (uniform && saved) (uniform.value as THREE.Color).copy(saved);
        });
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.composer.dispose();
  }
}
