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
  /** Optional lighting mood so glass/metal reflections match Day, Golden Hour, or Dusk. */
  lightingMode?: 'day' | 'golden-hour' | 'dusk';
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

/** Fast deterministic integer hash -> [0,1). ~6-8x faster than Math.sin per octave. */
function hash3(x: number, y: number, z: number): number {
  let h =
    Math.imul(x | 0, 374761393) ^
    Math.imul(y | 0, 668265263) ^
    Math.imul(z | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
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

interface HdriPalette {
  zenith: Vec3;
  mid: Vec3;
  horizon: Vec3;
  paving: Vec3;
  lawn: Vec3;
  road: Vec3;
  tree: Vec3;
  building: Vec3;
  cloudBoost: Vec3;
  sunDisc: Vec3;
  sunGlow: Vec3;
}

const HDRI_PALETTES: Record<'day' | 'golden-hour' | 'dusk', HdriPalette> = {
  day: {
    zenith: [0.12, 0.34, 0.78],
    mid: [0.34, 0.58, 0.92],
    horizon: [0.88, 0.94, 1.02],
    // Darker ground hemisphere creates crisp architectural horizon split in glass & metal
    paving: [0.22, 0.19, 0.15],
    lawn: [0.09, 0.20, 0.08],
    road: [0.08, 0.09, 0.10],
    tree: [0.06, 0.13, 0.07],
    building: [0.22, 0.24, 0.28],
    cloudBoost: [2.1, 2.15, 2.25],
    sunDisc: [28, 21, 12],
    sunGlow: [6.0, 4.4, 2.4],
  },
  'golden-hour': {
    zenith: [0.10, 0.20, 0.48],
    mid: [0.55, 0.42, 0.36],
    horizon: [1.15, 0.68, 0.34],
    paving: [0.18, 0.13, 0.09],
    lawn: [0.07, 0.12, 0.05],
    road: [0.06, 0.06, 0.07],
    tree: [0.05, 0.08, 0.05],
    building: [0.18, 0.15, 0.14],
    cloudBoost: [2.2, 1.45, 0.85],
    sunDisc: [24, 12, 4.5],
    sunGlow: [6.2, 3.0, 1.1],
  },
  dusk: {
    zenith: [0.02, 0.04, 0.12],
    mid: [0.06, 0.10, 0.22],
    horizon: [0.22, 0.18, 0.26],
    paving: [0.04, 0.04, 0.05],
    lawn: [0.02, 0.04, 0.03],
    road: [0.02, 0.02, 0.03],
    tree: [0.02, 0.03, 0.03],
    building: [0.05, 0.06, 0.08],
    cloudBoost: [0.35, 0.28, 0.36],
    sunDisc: [3.2, 1.8, 1.0],
    sunGlow: [0.9, 0.55, 0.35],
  },
};

export function createArchHdriEquirectTexture(
  options: ArchHdriOptions
): { texture: THREE.DataTexture; stats: ArchHdriStats } {
  const width = options.width ?? 1024;
  const height = width / 2;
  const pal = HDRI_PALETTES[options.lightingMode ?? 'day'];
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

  // Precompute azimuth trig tables once per bake
  const cosPhiArr = new Float32Array(width);
  const sinPhiArr = new Float32Array(width);
  for (let col = 0; col < width; col++) {
    const phi = ((col + 0.5) / width - 0.5) * Math.PI * 2;
    cosPhiArr[col] = Math.cos(phi);
    sinPhiArr[col] = Math.sin(phi);
  }

  let peak = 0;
  let sum = 0;

  for (let row = 0; row < height; row++) {
    const v = (row + 0.5) / height;
    const elevation = (v - 0.5) * Math.PI;
    const dirY = Math.sin(elevation);
    const cosEl = Math.cos(elevation);

    for (let col = 0; col < width; col++) {
      const u = (col + 0.5) / width;
      const dirX = cosPhiArr[col] * cosEl;
      const dirZ = sinPhiArr[col] * cosEl;

      let color: Vec3;
      if (dirY >= 0) {
        color =
          dirY > 0.12
            ? mix3(pal.mid, pal.zenith, smoothstep(0.12, 0.65, dirY))
            : mix3(pal.horizon, pal.mid, smoothstep(-0.08, 0.12, dirY));

        // Seamless wrapped horizon silhouette band (trees & neighboring massing)
        const segment = Math.floor(u * 72) % 72;
        const segHash = hash3(segment, 37, 91);
        const bandTop = 0.015 + segHash * 0.075;
        if (dirY < bandTop) {
          const isTree = hash3(segment, 83, 19) > 0.42;
          const base = isTree ? pal.tree : pal.building;
          const ragged =
            bandTop * (0.82 + 0.36 * valueNoise(dirX * 26, 4.2, dirZ * 26));
          const cover = 1 - smoothstep(ragged * 0.86, ragged, dirY);
          const tone = 0.85 + segHash * 0.35;
          color = mix3(
            color,
            [base[0] * tone, base[1] * tone, base[2] * tone],
            cover
          );
        }

        // High-dynamic-range sunlit cumulus clouds for crisp specular glass reflections
        if (dirY > 0.04) {
          const n = fbm(dirX * 3.1 + 7.7, dirY * 5.2, dirZ * 3.1 + 2.9);
          const cloud =
            smoothstep(0.56, 0.80, n) * smoothstep(0.04, 0.20, dirY);
          if (cloud > 0) {
            const sunSide =
              0.72 + 0.52 * Math.max(0, dirX * sun[0] + dirZ * sun[2]);
            const cloudColor: Vec3 = [
              pal.cloudBoost[0] * sunSide,
              pal.cloudBoost[1] * sunSide,
              pal.cloudBoost[2] * sunSide,
            ];
            color = mix3(color, cloudColor, cloud * 0.62);
          }
        }
      } else {
        const down = clamp01(-dirY * 2.6);
        const lawn =
          smoothstep(0.52, 0.72, fbm(dirX * 4.4 + 1.3, 0.8, dirZ * 4.4 + 6.1)) *
          (1 - down * 0.55);
        color = mix3(pal.paving, pal.lawn, lawn);
        const roadBand =
          smoothstep(0.1, 0.22, -dirY) * (1 - smoothstep(0.34, 0.55, -dirY));
        color = mix3(color, pal.road, roadBand * 0.5);
        color = mix3(pal.horizon, color, smoothstep(0, 0.045, -dirY));
        color = mix3(color, [pal.paving[0] * 0.65, pal.paving[1] * 0.65, pal.paving[2] * 0.65], down * 0.45);
      }

      // HDR sun disc + atmospheric aureole on the real-sun direction
      const cosAngle = dirX * sun[0] + dirY * sun[1] + dirZ * sun[2];
      if (cosAngle > 0.99972) {
        color = [...pal.sunDisc] as Vec3;
      } else if (cosAngle > 0.88) {
        const inner = Math.pow(Math.max(0, cosAngle), 420);
        const outer = Math.pow(Math.max(0, cosAngle), 10);
        color = [
          color[0] + pal.sunGlow[0] * inner + pal.sunGlow[0] * 0.055 * outer,
          color[1] + pal.sunGlow[1] * inner + pal.sunGlow[1] * 0.055 * outer,
          color[2] + pal.sunGlow[2] * inner + pal.sunGlow[2] * 0.055 * outer,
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
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  return {
    texture,
    stats: { width, height, peak, mean: sum / (width * height) },
  };
}
