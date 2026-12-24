/**
 * Stage 10 — Fenestra interior-mapping windows (own implementation).
 *
 * Idea credited to three-fenestra (MIT): a window pane is ONE plane whose
 * fragment shader raycasts a virtual room box behind the glass, so the
 * interior (back/side walls, floor, ceiling, picture, pendant, sofa, rug)
 * parallaxes correctly in the hero view with a single draw call per window
 * and no interior geometry. Curtains / sheer / blinds are a second layer
 * in the same shader, in front of the room. This file is original code
 * written for Facade Studio — no three-fenestra source was copied.
 *
 * Ortho clean: a shared uOrtho uniform blends the view ray to straight-on,
 * so Front Ortho / Render Sheet ortho shows a flat, clean interior with
 * zero parallax skew (Exact Colour still swaps in the flat 2D pane hex).
 * Shared uWarm follows the Day/Golden/Dusk sun setting: at dusk the room
 * lamps glow warm through the glass.
 */
import * as THREE from 'three';
import type { CurtainStyle } from './elements';

export type FenestraStyle = CurtainStyle | 'open-interior';

const STYLE_ID: Record<FenestraStyle, number> = {
  'sheer-drapes': 0,
  sheer: 1,
  drapes: 2,
  'open-drapes': 3,
  blinds: 4,
  'open-interior': 5,
};

/** Uniform objects shared by every fenestra material (one update/frame). */
export const FENESTRA_SHARED = {
  uOrtho: { value: 0 },
  uWarm: { value: 0 },
  uDaylight: { value: 1 },
};

/** Call once per frame before rendering. */
export function updateFenestraShared(
  camera: THREE.Camera,
  warm: number
): void {
  const isOrtho = (camera as THREE.OrthographicCamera).isOrthographicCamera;
  FENESTRA_SHARED.uOrtho.value = isOrtho ? 1 : 0;
  FENESTRA_SHARED.uWarm.value = warm;
  FENESTRA_SHARED.uDaylight.value = 1 - warm * 0.45;
}

const VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vLocal;
varying vec3 vCamLocal;
void main() {
  vUv = uv;
  vLocal = position;
  // Camera in pane-local feet (handles side/rear rotation + mirroring).
  vCamLocal = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vLocal;
varying vec3 vCamLocal;
uniform vec2 uSize;      // pane width/height, feet
uniform float uDepth;    // virtual room depth, feet
uniform float uStyle;    // 0 sheer+drapes 1 sheer 2 drapes 3 open 4 blinds 5 open-interior
uniform float uSeed;
uniform vec3 uDrape;
uniform vec3 uWall;
uniform float uOrtho;
uniform float uWarm;
uniform float uDaylight;

float hash(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
float box2(vec2 p, vec2 b) {
  vec2 d = abs(p) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}
float rectMask(vec2 p, vec2 c, vec2 half_) {
  return 1.0 - smoothstep(-0.015, 0.015, box2(p - c, half_));
}

void main() {
  vec2 uv = vUv;
  float W = uSize.x;
  float H = uSize.y;
  // Ray through this pane point into the virtual room (pane at z=0,
  // room extends to z=-uDepth, walls at x=+-W/2, y=+-H/2).
  vec3 p = vec3(vLocal.xy, 0.0);
  vec3 dir = normalize(p - vCamLocal);
  dir = normalize(mix(dir, vec3(0.0, 0.0, -1.0), uOrtho));
  vec3 bmin = vec3(-W * 0.5, -H * 0.5, -uDepth);
  vec3 bmax = vec3(W * 0.5, H * 0.5, 0.0);
  vec3 t1 = (bmin - p) / dir;
  vec3 t2 = (bmax - p) / dir;
  vec3 tmax = max(t1, t2);
  float t = min(min(tmax.x, tmax.y), tmax.z);
  vec3 hit = p + dir * t;
  // Which face: 0 back, 1 side, 2 floor, 3 ceiling
  float face = 0.0;
  if (t == tmax.x) face = 1.0;
  else if (t == tmax.y) face = dir.y > 0.0 ? 3.0 : 2.0;

  float seedA = hash(uSeed);
  float seedB = hash(uSeed + 17.0);
  vec3 wall = uWall;
  vec3 col = wall;

  if (face < 0.5) {
    // ---- Back wall: panel mouldings, picture, sideboard, sofa ----
    vec2 q = hit.xy;
    col = wall * (0.94 + 0.06 * smoothstep(-H * 0.5, H * 0.5, q.y));
    // Wainscot rail + skirting
    col = mix(col, wall * 0.82, rectMask(q, vec2(0.0, -H * 0.30), vec2(W * 0.5, 0.035)));
    col = mix(col, wall * 0.72, rectMask(q, vec2(0.0, -H * 0.47), vec2(W * 0.5, H * 0.03)));
    // Wall panel moulding rectangles
    for (int i = 0; i < 3; i++) {
      float cx = (float(i) - 1.0) * W * 0.32;
      float d = abs(box2(q - vec2(cx, H * 0.02), vec2(W * 0.13, H * 0.34)));
      col = mix(col, wall * 0.86, (1.0 - smoothstep(0.008, 0.03, d)) * 0.7);
    }
    // Picture frame + art (seeded position / palette)
    vec2 picC = vec2((seedA - 0.5) * W * 0.34, H * (0.10 + seedB * 0.08));
    vec2 picH = vec2(min(W * 0.17, 1.15), H * 0.17);
    col = mix(col, vec3(0.32, 0.23, 0.15), rectMask(q, picC, picH));
    vec3 art = mix(vec3(0.78, 0.72, 0.60), vec3(0.45, 0.55, 0.52), seedB);
    vec2 aq = (q - picC) / max(picH, vec2(0.001));
    art *= 0.9 + 0.18 * sin(aq.x * 3.1 + seedA * 6.0) * cos(aq.y * 2.3);
    art = mix(art, vec3(0.72, 0.48, 0.30), smoothstep(0.25, -0.35, aq.y + aq.x * 0.4) * 0.55);
    col = mix(col, art, rectMask(q, picC, picH * 0.86));
    // Sofa back + cushions low against the wall (only tall panes)
    if (H > 3.4) {
      vec3 sofa = mix(vec3(0.62, 0.50, 0.40), vec3(0.52, 0.56, 0.53), seedA);
      float sofaM = rectMask(q, vec2(0.0, -H * 0.40), vec2(W * 0.30, H * 0.10));
      col = mix(col, sofa, sofaM);
      float cush = rectMask(q, vec2(-W * 0.15, -H * 0.385), vec2(W * 0.135, H * 0.075))
                 + rectMask(q, vec2(W * 0.15, -H * 0.385), vec2(W * 0.135, H * 0.075));
      col = mix(col, sofa * 1.14, clamp(cush, 0.0, 1.0) * 0.85);
      col = mix(col, sofa * 0.8, rectMask(q, vec2(0.0, -H * 0.315), vec2(W * 0.30, 0.02)));
    }
  } else if (face < 1.5) {
    // ---- Side wall: darker, sconce glow, skirting ----
    float side = hit.x < 0.0 ? 0.78 : 0.88;
    col = wall * side;
    vec2 q = vec2(hit.z, hit.y);
    col = mix(col, wall * side * 0.8, rectMask(q, vec2(-uDepth * 0.5, -H * 0.47), vec2(uDepth * 0.5, H * 0.03)));
    float sconce = exp(-pow(length(q - vec2(-uDepth * 0.55, H * 0.18)) * 1.6, 2.0));
    col += vec3(1.0, 0.72, 0.42) * sconce * (0.10 + uWarm * 0.55);
  } else if (face < 2.5) {
    // ---- Floor: wood planks + rug ----
    float plank = fract(hit.x * 1.7 + floor(-hit.z * 0.9) * 0.37);
    vec3 wood = mix(vec3(0.52, 0.38, 0.25), vec3(0.64, 0.48, 0.32), plank);
    float seam = smoothstep(0.0, 0.05, plank) * smoothstep(1.0, 0.95, plank);
    col = wood * (0.82 + 0.18 * seam);
    float rug = rectMask(hit.xz, vec2(0.0, -uDepth * 0.58), vec2(W * 0.30, uDepth * 0.26));
    vec3 rugCol = mix(vec3(0.62, 0.50, 0.40), vec3(0.45, 0.50, 0.52), seedB);
    float rugBorder = rectMask(hit.xz, vec2(0.0, -uDepth * 0.58), vec2(W * 0.26, uDepth * 0.22));
    col = mix(col, rugCol * 0.85, rug);
    col = mix(col, rugCol, rugBorder);
  } else {
    // ---- Ceiling: cove light strip near back wall ----
    col = wall * 1.04;
    float cove = exp(-pow((hit.z + uDepth * 0.86) * 1.4, 2.0));
    col += vec3(1.0, 0.80, 0.55) * cove * (0.06 + uWarm * 0.5);
  }

  // Pendant lamp: ray-sphere glow + shade silhouette
  vec3 pend = vec3((seedA - 0.5) * W * 0.2, H * 0.30, -uDepth * 0.52);
  vec3 oc = p - pend;
  float bq = dot(oc, dir);
  float cq = dot(oc, oc) - 0.30 * 0.30;
  float disc = bq * bq - cq;
  if (disc > 0.0 && -bq > 0.0) {
    col = mix(col, vec3(0.30, 0.22, 0.16), 0.85);
  }
  float glowD = length(oc - dir * max(-bq, 0.0));
  col += vec3(1.0, 0.74, 0.44) * exp(-glowD * glowD * 2.2) * (0.05 + uWarm * 0.6);

  // Depth shading: deeper = dimmer, corners vignette (room AO feel)
  float depthF = clamp(t / max(uDepth, 0.001), 0.0, 1.0);
  col *= 1.0 - depthF * 0.16; // v17.21: daylight interior, not a dark cave
  vec2 vc = uv - 0.5;
  col *= 1.0 - dot(vc, vc) * 0.14;

  // ---- Curtain / blind layer (near plane, extra parallax shift) ----
  vec2 viewOff = clamp(vCamLocal.xy / max(vCamLocal.z, 2.0), vec2(-0.7), vec2(0.7));
  vec2 cuv = uv + viewOff * 0.035 * (1.0 - uOrtho);
  float style = uStyle;
  if (style > 3.5 && style < 4.5) {
    // Venetian blinds: tilted slats, ladder cords, headrail
    float slats = max(10.0, H * 5.5);
    float sy = fract(cuv.y * slats);
    float slatShade = 0.72 + 0.38 * smoothstep(0.0, 0.75, sy);
    slatShade *= 0.55 + 0.45 * smoothstep(0.92, 1.0, sy); // gap shadow line
    vec3 blind = vec3(0.93, 0.90, 0.84) * slatShade;
    float cord = smoothstep(0.012, 0.0, abs(fract(cuv.x * 3.0 + 0.5) - 0.5) / 3.0);
    blind *= 1.0 - cord * 0.18;
    float head = smoothstep(0.965, 0.985, cuv.y);
    blind = mix(blind, vec3(0.80, 0.77, 0.71), head);
    col = mix(col, blind, 0.94);
  } else if (style < 4.5 || style > 4.5) {
    bool closed = style > 1.5 && style < 2.5;
    bool sheerOnly = style > 0.5 && style < 1.5;
    bool open = style > 2.5;
    // Sheer: full-width translucent folds (not when drapes closed / open)
    if (!closed && !open) {
      float fold = 0.5 + 0.5 * sin(cuv.x * W * 14.0 + sin(cuv.y * 3.0) * 0.6);
      vec3 sheer = vec3(0.94, 0.90, 0.83) * (0.80 + fold * 0.20);
      col = mix(col, sheer, sheerOnly ? 0.60 : 0.48); // v17.21 brighter sheer by day
    }
    // Side drapes with tieback pinch
    if (!sheerOnly && style < 4.5) {
      float baseW = closed ? 0.52 : open ? 0.11 : 0.14;
      float pinch = 1.0 - 0.38 * exp(-pow((cuv.y - 0.36) * 4.5, 2.0)) * (closed ? 0.0 : 1.0);
      float edge = baseW * pinch * (0.92 + 0.08 * sin(cuv.y * 9.0 + uSeed));
      float inL = smoothstep(edge, edge - 0.012, cuv.x);
      float inR = smoothstep(1.0 - edge, 1.0 - edge + 0.012, cuv.x);
      float foldL = 0.5 + 0.5 * sin(cuv.x * W * 22.0);
      float foldR = 0.5 + 0.5 * sin((1.0 - cuv.x) * W * 22.0 + 1.7);
      vec3 drapeL = uDrape * (0.82 + foldL * 0.48);
      vec3 drapeR = uDrape * (0.82 + foldR * 0.48);
      // Hem shadow at the bottom, light falloff toward tieback
      drapeL *= 0.85 + 0.15 * smoothstep(0.0, 0.25, cuv.y);
      drapeR *= 0.85 + 0.15 * smoothstep(0.0, 0.25, cuv.y);
      col = mix(col, drapeL, inL);
      col = mix(col, drapeR, inR);
      // Curtain rod shadow line at top
      col *= 1.0 - smoothstep(0.975, 1.0, cuv.y) * 0.25;
    }
  }

  // ---- Glass: subtle sky sheen + diagonal streak, never a mirror ----
  vec3 viewDir = normalize(vCamLocal - p);
  float fres = pow(1.0 - clamp(viewDir.z, 0.0, 1.0), 2.0);
  vec3 sky = mix(vec3(0.62, 0.72, 0.82), vec3(0.85, 0.90, 0.95), uv.y);
  float streak = exp(-pow((uv.x + uv.y * 0.55 - 0.85 - seedA * 0.3) * 3.2, 2.0));
  col = mix(col, sky, clamp(0.22 + fres * 0.38 + streak * 0.12, 0.0, 0.58) * uDaylight);
  // Interior reads slightly darker than the sunlit facade by day,
  // warm and glowing at dusk.
  col *= (1.32 + uWarm * 0.18) * (0.94 + uDaylight * 0.12); // v17.21 bright room by day, warm glow dusk
  col = mix(col, col * vec3(1.08, 0.94, 0.80), uWarm * 0.6);

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export interface FenestraOptions {
  widthFt: number;
  heightFt: number;
  style: FenestraStyle;
  drapeColor?: string;
  seed?: number;
}

/** One interior-mapping pane material. Opaque, one draw call. */
export function createFenestraMaterial(
  opts: FenestraOptions
): THREE.ShaderMaterial {
  const seed = opts.seed ?? 1;
  const wallTints = ['#E3D5BC', '#DCCDB2', '#E8DCC4', '#D8C8AC'];
  const wall = new THREE.Color(wallTints[Math.abs(Math.round(seed)) % 4]);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uSize: { value: new THREE.Vector2(opts.widthFt, opts.heightFt) },
      uDepth: {
        value: Math.max(3.5, Math.min(11, opts.heightFt * 1.35)),
      },
      uStyle: { value: STYLE_ID[opts.style] },
      uSeed: { value: seed },
      uDrape: { value: new THREE.Color(opts.drapeColor ?? '#C9A27E') },
      uWall: { value: wall },
      uOrtho: FENESTRA_SHARED.uOrtho,
      uWarm: FENESTRA_SHARED.uWarm,
      uDaylight: FENESTRA_SHARED.uDaylight,
    },
    side: THREE.DoubleSide,
  });
  mat.userData.__fenestra = true;
  // Exact Colour ortho: flat 2D pane hex, exactly like plain glass.
  mat.userData.__exactHex = '#B9CFE2';
  mat.userData.__exactOpacity = 1;
  return mat;
}

/** Rectangular fenestra pane mesh centred at origin (caller positions it). */
export function createFenestraPane(opts: FenestraOptions): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(opts.widthFt, opts.heightFt);
  const mesh = new THREE.Mesh(geo, createFenestraMaterial(opts));
  mesh.name = 'FenestraGlass';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/** Fenestra material on a caller-supplied geometry (arch / circle panes).
 *  Geometry must carry uv 0..1 across the pane and local xy in feet
 *  centred on the pane centre. */
export function createFenestraMesh(
  geometry: THREE.BufferGeometry,
  opts: FenestraOptions
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, createFenestraMaterial(opts));
  mesh.name = 'FenestraGlass';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/** Deterministic per-element seed from id + position. */
export function fenestraSeed(id: string, xInches: number, yInches: number): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (Math.abs(h) % 997) + Math.round(xInches) * 0.01 + Math.round(yInches) * 0.001;
}
