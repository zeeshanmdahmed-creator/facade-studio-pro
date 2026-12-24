/**
 * Stage 9 — own procedural HDRI sky environment (no CDN, no downloaded
 * HDRI file, nothing to licence: generated in code for Facade Studio).
 *
 * A float equirectangular texture (HDR values > 1 for the sun disc) is
 * baked on-device and run through PMREM as `scene.environment` only —
 * never `scene.background`, so the editor/scene backdrop colours are
 * exactly as before. The sky gradient stops match the existing sky dome
 * (#2F6FAE / #6FA8D8 / #B9D2E6 premium grade); below the horizon there is
 * warm paving + lawn bounce and a distant tree/building silhouette band,
 * plus soft procedural clouds, so glass and metal have real structure to
 * reflect instead of a flat gradient. The sun disc + glow sit on the
 * shared real-sun direction (archSunCalc), so reflection highlights
 * agree with the directional-light shadows.
 *
 * Equirect convention matches three.js `equirectUv`:
 *   u = atan2(dir.z, dir.x) / 2pi + 0.5,  v = asin(dir.y) / pi + 0.5
 * DataTexture row 0 is v = 0 (below horizon), flipY stays false.
 */
import * as THREE from 'three';

export interface ArchHdriOptions {
  /** Unit vector pointing TOWARD the sun in scene space. */
  sunDirection: { x: number; y: number; z: number };
  /** Equirect width; height is half. Phones use 512, desktop 1024. */
  width?: number;
}

export interface ArchHdriStats {
  width: number;
  height: number;
  /** Peak (sun disc) luminance in the baked HDR data. */
  peak: number;
  /** Mean luminance over the whole sphere. */
  mean: number;
}

type Vec3 = [number, number, number];

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

/** Deterministic hash -> [0,1). No Math.random: same sky every load. */
function hash3(x: number, y: number, z: number): number {
  let h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  h -= Math.floor(h);
  return h;
}

/** Smooth 3D value noise for clouds / lawn patches. */
function valueNoise(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = x - xi;
  const yf = y - yi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = zf * zf * (3 - 2 * zf);
  const c000 = hash3(xi, yi, zi);
  const c100 = hash3(xi + 1, yi, zi);
  const c010 = hash3(xi, yi + 1, zi);
  const c110 = hash3(xi + 1, yi + 1, zi);
  const c001 = hash3(xi, yi, zi + 1);
  const c101 = hash3(xi + 1, yi, zi + 1);
  const c011 = hash3(xi, yi + 1, zi + 1);
  const c111 = hash3(xi + 1, yi + 1, zi + 1);
  return lerp(
    lerp(lerp(c000, c100, u), lerp(c010, c110, u), v),
    lerp(lerp(c001, c101, u), lerp(c011, c111, u), v),
    w
  );
}

function fbm(x: number, y: number, z: number): number {
  let sum = 0;
  let amp = 0.55;
  let fx = x;
  let fy = y;
  let fz = z;
  for (let i = 0; i < 4; i++) {
    sum += amp * valueNoise(fx, fy, fz);
    fx = fx * 2.03 + 11.3;
    fy = fy * 2.03 + 7.1;
    fz = fz * 2.03 + 5.7;
    amp *= 0.5;
  }
  return sum; // ~0..1.03
}

/* Linear HDR palette. Sky stops are the premium dome colours lifted to
 * environment brightness; ground stops are the warm bounce the raster
 * lights already fake (paving / lawn / road). */
const SKY_ZENITH: Vec3 = [0.11, 0.3, 0.66];
const SKY_MID: Vec3 = [0.3, 0.52, 0.82];
const SKY_HORIZON: Vec3 = [0.78, 0.87, 0.97];
const GROUND_PAVING: Vec3 = [0.46, 0.4, 0.31];
const GROUND_LAWN: Vec3 = [0.15, 0.34, 0.13];
const GROUND_ROAD: Vec3 = [0.16, 0.17, 0.19];
const SILHOUETTE_TREE: Vec3 = [0.1, 0.22, 0.11];
const SILHOUETTE_BUILDING: Vec3 = [0.34, 0.38, 0.44];
const SUN_DISC: Vec3 = [26, 18.5, 9.5];
const SUN_GLOW: Vec3 = [5.5, 3.8, 1.9];

/**
 * Bake the equirect HDR sky. Caller owns the texture: feed it to
 * PMREMGenerator.fromEquirectangular, then dispose both.
 */
export function createArchHdriEquirectTexture(
  options: ArchHdriOptions
): { texture: THREE.DataTexture; stats: ArchHdriStats } {
  const width = options.width ?? 1024;
  const height = width / 2;
  const data = new Float32Array(width * height * 4);
  const sunLen =
    Math.hypot(
      options.sunDirection.x,
      options.sunDirection.y,
      options.sunDirection.z
    ) || 1;
  const sun: Vec3 = [
    options.sunDirection.x / sunLen,
    Math.max(0.03, options.sunDirection.y / sunLen),
    options.sunDirection.z / sunLen,
  ];

  let peak = 0;
  let sum = 0;

  for (let row = 0; row < height; row++) {
    const v = (row + 0.5) / height;
    const elevation = (v - 0.5) * Math.PI; // -pi/2 .. pi/2
    const dirY = Math.sin(elevation);
    const cosEl = Math.cos(elevation);
    for (let col = 0; col < width; col++) {
      const u = (col + 0.5) / width;
      const phi = (u - 0.5) * Math.PI * 2;
      const dirX = Math.cos(phi) * cosEl;
      const dirZ = Math.sin(phi) * cosEl;

      let color: Vec3;
      if (dirY >= 0) {
        // Sky dome stops, verbatim thresholds from the dome shader.
        color =
          dirY > 0.12
            ? mix3(SKY_MID, SKY_ZENITH, smoothstep(0.12, 0.65, dirY))
            : mix3(SKY_HORIZON, SKY_MID, smoothstep(-0.08, 0.12, dirY));

        // Distant silhouette band: azimuth segments alternate tree mass
        // and low buildings with hashed heights. This is the structure
        // glass/metal reflections pick up at grazing angles.
        const segment = Math.floor(u * 72);
        const segHash = hash3(segment, 3.7, 9.1);
        const bandTop = 0.015 + segHash * 0.075;
        if (dirY < bandTop) {
          const isTree = hash3(segment, 8.3, 1.9) > 0.42;
          const base = isTree ? SILHOUETTE_TREE : SILHOUETTE_BUILDING;
          // Ragged top edge + slight per-segment tone variation.
          const ragged =
            bandTop *
            (0.82 + 0.36 * valueNoise(dirX * 26, 4.2, dirZ * 26));
          const cover = 1 - smoothstep(ragged * 0.86, ragged, dirY);
          const tone = 0.85 + segHash * 0.4;
          color = mix3(color, [base[0] * tone, base[1] * tone, base[2] * tone], cover);
        }

        // Soft clouds: fbm on the direction, only above the silhouette,
        // brighter on the sun side. Kept subtle — bright daylight sky.
        if (dirY > 0.04) {
          const n = fbm(dirX * 3.1 + 7.7, dirY * 5.2, dirZ * 3.1 + 2.9);
          const cloud =
            smoothstep(0.58, 0.82, n) * smoothstep(0.04, 0.22, dirY);
          if (cloud > 0) {
            const sunSide = 0.75 + 0.45 * Math.max(0, dirX * sun[0] + dirZ * sun[2]);
            const cloudColor: Vec3 = [
              1.05 * sunSide,
              1.08 * sunSide,
              1.12 * sunSide,
            ];
            color = mix3(color, cloudColor, cloud * 0.55);
          }
        }
      } else {
        // Ground hemisphere: warm paving with lawn patches and a darker
        // road band, fading to a neutral bounce at nadir.
        const down = clamp01(-dirY * 2.6);
        const lawn =
          smoothstep(0.52, 0.72, fbm(dirX * 4.4 + 1.3, 0.8, dirZ * 4.4 + 6.1)) *
          (1 - down * 0.55);
        color = mix3(GROUND_PAVING, GROUND_LAWN, lawn);
        const roadBand = smoothstep(0.1, 0.22, -dirY) * (1 - smoothstep(0.34, 0.55, -dirY));
        color = mix3(color, GROUND_ROAD, roadBand * 0.45);
        color = mix3(SKY_HORIZON, color, smoothstep(0, 0.06, -dirY));
        color = mix3(color, [0.3, 0.28, 0.24], down * 0.45);
      }

      // Sun disc + glow on the real-sun direction (HDR > 1).
      const cosAngle = dirX * sun[0] + dirY * sun[1] + dirZ * sun[2];
      if (cosAngle > 0.99972) {
        color = [...SUN_DISC] as Vec3;
      } else if (cosAngle > 0.9) {
        const inner = Math.pow(Math.max(0, cosAngle), 420);
        const outer = Math.pow(Math.max(0, cosAngle), 10);
        color = [
          color[0] + SUN_GLOW[0] * inner + SUN_GLOW[0] * 0.055 * outer,
          color[1] + SUN_GLOW[1] * inner + SUN_GLOW[1] * 0.055 * outer,
          color[2] + SUN_GLOW[2] * inner + SUN_GLOW[2] * 0.055 * outer,
        ];
      }

      const idx = (row * width + col) * 4;
      data[idx] = color[0];
      data[idx + 1] = color[1];
      data[idx + 2] = color[2];
      data[idx + 3] = 1;
      const lum = 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2];
      if (lum > peak) peak = lum;
      sum += lum;
    }
  }

  const texture = new THREE.DataTexture(
    data,
    width,
    height,
    THREE.RGBAFormat,
    THREE.FloatType
  );
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.NoColorSpace; // linear HDR data
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  return {
    texture,
    stats: { width, height, peak, mean: sum / (width * height) },
  };
}
