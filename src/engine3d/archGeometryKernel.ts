import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { DEFAULT_WALL_COLOR } from '../lib/colors';
import {
  ELEMENT_CATEGORY_BY_KIND,
  type FacadeElement,
  type FacadeSide,
} from '../lib/elements';
import { elementDepthFt as schemaElementDepthFt } from '../lib/elementSchema';
import {
  type ElevationModel,
  type WallFinish,
  computeElevationModel,
} from '../lib/elevation';
import {
  type FloorMaterialAssignment,
  effectiveTileFt,
  getLibraryMaterial,
  getMaterialCanvas,
  getMaterialPbrCanvases,
} from '../lib/materialLibrary';
import {
  type FenestraStyle,
  createFenestraPane,
  fenestraSeed,
} from '../lib/archFenestra';
import { buildShrubPlant } from '../lib/archPlants3d';
import type { VendorTextureRecord } from '../lib/vendorProject';

// ---------------------------------------------------------------------------
// 1. Architectural Palette, Scale Constants & Shared Unit Geometries
// ---------------------------------------------------------------------------

export const IN = 1 / 12; // inches -> feet
export const SKIN_FT = 0.78; // perforated masonry wall skin thickness (ft)

export const GLASS_COLOR = '#24333F';
export const SLAB_COLOR = '#F4EFE3';
export const FRAME_COLOR = '#161D27';
export const MULLION_COLOR = '#232D3A';
export const METAL_COLOR = '#2C3442';
export const BRASS_COLOR = '#C9A227';
export const WOOD_COLOR = '#6B4226';
export const STONE_SILL_COLOR = '#E3DCCB';

export const FLOOR_LABELS = ['GF', 'FF', 'SF', 'TF', '4F', '5F', '6F'] as const;

const TEXTURE_SIZE =
  typeof window !== 'undefined' &&
  (Math.min(window.innerWidth, window.innerHeight) < 700 ||
    window.matchMedia?.('(pointer: coarse)').matches)
    ? 512
    : 1024;

/** Shared GPU-instanced primitives (never disposed per scene rebuild). */
export const UNIT_BEVEL_BOX = new RoundedBoxGeometry(1, 1, 1, 2, 0.016);
export const UNIT_SHARP_BOX = new THREE.BoxGeometry(1, 1, 1);
export const UNIT_CYL12 = new THREE.CylinderGeometry(1, 1, 1, 12);
export const UNIT_CYL20 = new THREE.CylinderGeometry(1, 1, 1, 20);
export const UNIT_SPHERE = new THREE.IcosahedronGeometry(1, 1);

export const SHARED_ENGINE_GEOS = new Set<THREE.BufferGeometry>([
  UNIT_BEVEL_BOX,
  UNIT_SHARP_BOX,
  UNIT_CYL12,
  UNIT_CYL20,
  UNIT_SPHERE,
]);

export interface OpeningRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface BuildCtx {
  group: THREE.Group;
  currentGroup?: THREE.Group;
  mats: Map<string, THREE.Material>;
  ledMaterials?: THREE.MeshStandardMaterial[];
  depth: number;
  faceZ: Map<string, number>;
  openingIds?: Set<string>;
  model: ElevationModel;
  frontModel?: ElevationModel;
  side?: FacadeSide;
  cornerSide?: 'left' | 'right';
  elements?: readonly FacadeElement[];
  allElements?: readonly FacadeElement[];
  floorColors: Record<number, string>;
  floorFinishes?: Record<number, WallFinish>;
  floorMaterials?: Record<number, FloorMaterialAssignment>;
  fenestra?: boolean;
  plants?: boolean;
}

// ---------------------------------------------------------------------------
// 2. Utility Math, Footprint & Color Helpers
// ---------------------------------------------------------------------------

export function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function customColor(el: FacadeElement, fallback: string): string {
  return el.color && el.color.toUpperCase() !== '#FFFFFF' ? el.color : fallback;
}

export function shadeHex(hex: string, factor: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return hex;
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

export function buildingDepthFt(
  frontWidthFt: number,
  sideWidthsFeet?: Record<FacadeSide, number>,
  cornerSide: 'left' | 'right' = 'left'
): number {
  const widths = [
    sideWidthsFeet?.left,
    sideWidthsFeet?.right,
    sideWidthsFeet?.[cornerSide],
  ].filter((w): w is number => typeof w === 'number' && w > 0);
  return widths.length
    ? Math.max(...widths)
    : Math.min(35, Math.max(15, frontWidthFt * 0.8));
}

export function leftOffsetFt(
  frontWidthFt: number,
  sideWidthsFeet?: Record<FacadeSide, number>,
  cornerSide: 'left' | 'right' = 'left'
): number {
  const D = buildingDepthFt(frontWidthFt, sideWidthsFeet, cornerSide);
  const lw = sideWidthsFeet?.left;
  return lw && lw > 0 ? Math.max(0, D - lw) : 0;
}

export function sideModelFor(
  frontModel: ElevationModel,
  widthFt: number
): ElevationModel {
  return computeElevationModel(
    widthFt,
    frontModel.upperFloors,
    frontModel.plinthTopInches,
    frontModel.buildingGeometry
  );
}

export function elementDepthFt(el: FacadeElement): number {
  if (typeof el.projectionInches === 'number' && Number.isFinite(el.projectionInches)) {
    return Math.max(0.05, Math.min(12, el.projectionInches * IN));
  }
  const base = schemaElementDepthFt({
    ...el,
    projectionInches: undefined,
    depthShadow: undefined,
  });
  if (typeof el.depthShadow === 'number' && Number.isFinite(el.depthShadow)) {
    if (el.depthShadow === 0) return 0.08;
    const scale = 0.45 + (el.depthShadow / 100) * 1.2;
    return Math.max(0.1, base * scale);
  }
  return base;
}

// ---------------------------------------------------------------------------
// 3. Procedural PBR Texture Engine (Albedo + Sobel Normal + Roughness)
// ---------------------------------------------------------------------------

export type TextureKind =
  | 'plaster'
  | 'stone'
  | 'wood'
  | 'brick'
  | 'terracotta'
  | 'paving'
  | 'lawn'
  | 'jaali'
  | 'marble'
  | 'fluted'
  | 'shutter'
  | 'tile'
  | 'shingle'
  | 'hslat'
  | 'rubble'
  | 'stacked'
  | 'mesh'
  | 'perforated'
  | 'corrugated'
  | 'leaf'
  | 'panelgrid'
  | 'cementboard'
  | 'vwood'
  | 'solar'
  | 'motif'
  | 'granite'
  | 'acp'
  | 'laminate'
  | 'kota'
  | 'concrete'
  | 'teak';

const MATERIAL_PRESETS: Record<
  TextureKind,
  { label: string; scaleFt: number; roughness: number; normal: number }
> = {
  plaster: { label: 'Plaster / paint', scaleFt: 6, roughness: 0.92, normal: 0.25 },
  stone: { label: 'Ashlar stone', scaleFt: 6, roughness: 0.85, normal: 0.8 },
  wood: { label: 'Wood plank / WPC', scaleFt: 11.3, roughness: 0.7, normal: 0.4 },
  brick: { label: 'Exposed brick', scaleFt: 8.5, roughness: 0.9, normal: 0.85 },
  terracotta: { label: 'Terracotta tile', scaleFt: 6, roughness: 0.85, normal: 0.6 },
  paving: { label: 'Paving slabs', scaleFt: 8, roughness: 0.95, normal: 0.4 },
  lawn: { label: 'Lawn', scaleFt: 6, roughness: 1, normal: 0.3 },
  jaali: { label: 'Jaali screen', scaleFt: 4, roughness: 0.9, normal: 0.7 },
  marble: { label: 'Marble', scaleFt: 8, roughness: 0.35, normal: 0.15 },
  fluted: { label: 'Fluted panel', scaleFt: 4, roughness: 0.75, normal: 0.6 },
  shutter: { label: 'Roller shutter', scaleFt: 2, roughness: 0.45, normal: 0.6 },
  tile: { label: 'Ceramic tile', scaleFt: 4, roughness: 0.55, normal: 0.3 },
  shingle: { label: 'Shingle', scaleFt: 10.7, roughness: 0.9, normal: 0.6 },
  hslat: { label: 'Horizontal slat', scaleFt: 3, roughness: 0.85, normal: 0.6 },
  rubble: { label: 'Random rubble stone', scaleFt: 6, roughness: 0.92, normal: 0.9 },
  stacked: { label: 'Stacked ledgestone', scaleFt: 12, roughness: 0.9, normal: 0.9 },
  mesh: { label: 'Metal mesh', scaleFt: 2, roughness: 0.55, normal: 0.5 },
  perforated: { label: 'Perforated sheet', scaleFt: 2, roughness: 0.55, normal: 0.5 },
  corrugated: { label: 'Corrugated sheet', scaleFt: 3, roughness: 0.5, normal: 0.7 },
  leaf: { label: 'Leaf jaali', scaleFt: 4, roughness: 0.9, normal: 0.7 },
  panelgrid: { label: 'Modular cassette', scaleFt: 8, roughness: 0.42, normal: 0.3 },
  cementboard: { label: 'Fibre-cement board', scaleFt: 12, roughness: 0.95, normal: 0.35 },
  vwood: { label: 'Vertical timber plank', scaleFt: 8, roughness: 0.68, normal: 0.4 },
  solar: { label: 'Solar PV', scaleFt: 6, roughness: 0.35, normal: 0.2 },
  motif: { label: 'Parapet motif', scaleFt: 1.33, roughness: 0.85, normal: 0.3 },
  granite: { label: 'Granite', scaleFt: 6, roughness: 0.4, normal: 0.2 },
  acp: { label: 'ACP sheet', scaleFt: 16, roughness: 0.38, normal: 0.2 },
  laminate: { label: 'Laminate veneer', scaleFt: 8, roughness: 0.5, normal: 0.25 },
  kota: { label: 'Kota stone', scaleFt: 8, roughness: 0.6, normal: 0.35 },
  concrete: { label: 'Fair-face concrete', scaleFt: 12, roughness: 0.9, normal: 0.45 },
  teak: { label: 'Teak door leaf', scaleFt: 6, roughness: 0.6, normal: 0.35 },
};

const textureCache = new Map<string, THREE.CanvasTexture>();
const normalCache = new Map<string, THREE.CanvasTexture>();
const roughnessCache = new Map<string, THREE.CanvasTexture>();
let glassWaveNormalCache: THREE.CanvasTexture | null = null;
let sharedPlasterMicro: { bump: THREE.CanvasTexture; rough: THREE.CanvasTexture } | null = null;

function canvasTexture(kind: TextureKind, size = TEXTURE_SIZE): THREE.CanvasTexture {
  const cached = textureCache.get(kind);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d canvas unavailable');

  const rnd = mulberry(kind.length * 7919 + size);
  const S = 512;
  ctx.scale(size / S, size / S);
  ctx.fillStyle = '#EFEAE0';
  ctx.fillRect(0, 0, S, S);

  const speckle = (n: number, alpha: number, dark = true) => {
    for (let i = 0; i < n; i++) {
      const v = dark ? 60 + rnd() * 90 : 200 + rnd() * 55;
      ctx.fillStyle = `rgba(${v | 0},${v | 0},${(v - 4) | 0},${alpha})`;
      ctx.beginPath();
      ctx.arc(rnd() * S, rnd() * S, 0.6 + rnd() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  if (kind === 'plaster') {
    speckle(5200, 0.16);
    speckle(1200, 0.09, false);
  } else if (kind === 'marble') {
    speckle(700, 0.04);
    ctx.strokeStyle = 'rgba(120,128,140,0.28)';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      let x = rnd() * S;
      let y = rnd() * S;
      ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (rnd() - 0.5) * 90;
        y += (rnd() - 0.5) * 90;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (kind === 'terracotta') {
    speckle(900, 0.07);
    speckle(400, 0.05, false);
  } else if (kind === 'stone') {
    const courseH = 42;
    const blockW = 86;
    for (let row = 0, y = 0; y < S; row++, y += courseH) {
      const offset = row % 2 === 0 ? 0 : blockW / 2;
      for (let x = -blockW; x < S + blockW; x += blockW) {
        const shade = 188 + rnd() * 58;
        ctx.fillStyle = `rgb(${shade | 0},${(shade - 2) | 0},${(shade - 8) | 0})`;
        ctx.fillRect(x + offset + 1.5, y + 1.5, blockW - 3, courseH - 3);
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(x + offset + 1.5, y + 1.5, blockW - 3, 3);
      }
    }
    ctx.strokeStyle = 'rgba(52,46,38,0.9)';
    ctx.lineWidth = 2.5;
    for (let y = 0; y <= S; y += courseH) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y);
      ctx.stroke();
    }
    for (let row = 0, y = 0; y < S; row++, y += courseH) {
      const offset = row % 2 === 0 ? 0 : blockW / 2;
      for (let x = offset; x <= S; x += blockW) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + courseH);
        ctx.stroke();
      }
    }
    speckle(500, 0.05);
  } else if (kind === 'brick') {
    const courseH = 21;
    const blockW = 64;
    for (let row = 0, y = 0; y < S; row++, y += courseH) {
      const offset = row % 2 === 0 ? 0 : blockW / 2;
      for (let x = -blockW; x < S + blockW; x += blockW) {
        const shade = 182 + rnd() * 58;
        ctx.fillStyle = `rgb(${shade | 0},${(shade - 6) | 0},${(shade - 10) | 0})`;
        ctx.fillRect(x + offset + 1.5, y + 1.5, blockW - 3, courseH - 3);
      }
    }
    ctx.strokeStyle = 'rgba(90,88,84,0.5)';
    ctx.lineWidth = 2;
    for (let y = 0; y <= S; y += courseH) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y);
      ctx.stroke();
    }
    speckle(350, 0.05);
  } else if (kind === 'wood') {
    const plankH = 32;
    for (let y = 0; y < S; y += plankH) {
      const shade = 196 + rnd() * 50;
      ctx.fillStyle = `rgb(${shade | 0},${(shade - 8) | 0},${(shade - 20) | 0})`;
      ctx.fillRect(0, y + 1, S, plankH - 2);
      ctx.strokeStyle = 'rgba(52,32,16,0.72)';
      ctx.lineWidth = 1;
      for (let g = 0; g < 5; g++) {
        const gy = y + 4 + rnd() * (plankH - 8);
        ctx.beginPath();
        ctx.moveTo(0, gy);
        for (let x = 0; x <= S; x += 32) ctx.lineTo(x, gy + (rnd() - 0.5) * 3);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(55,38,22,0.75)';
      ctx.fillRect(0, y, S, 2);
    }
    speckle(250, 0.04);
  } else if (kind === 'fluted') {
    for (let x = 0; x < S; x += 16) {
      const shade = 228 + ((x / 16) % 2 === 0 ? 10 : -6);
      ctx.fillStyle = `rgb(${shade | 0},${shade | 0},${(shade - 4) | 0})`;
      ctx.fillRect(x, 0, 16, S);
      ctx.fillStyle = 'rgba(60,64,70,0.65)';
      ctx.fillRect(x + 14, 0, 2, S);
    }
    speckle(300, 0.04);
  } else if (kind === 'paving') {
    const slab = 128;
    for (let y = 0; y < S; y += slab) {
      for (let x = 0; x < S; x += slab) {
        const shade = 208 + rnd() * 30;
        ctx.fillStyle = `rgb(${shade | 0},${shade | 0},${(shade - 3) | 0})`;
        ctx.fillRect(x + 2, y + 2, slab - 4, slab - 4);
      }
    }
    speckle(900, 0.05);
  } else if (kind === 'lawn') {
    ctx.fillStyle = '#527A38';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 5200; i++) {
      const g = 92 + rnd() * 78;
      ctx.strokeStyle = `rgba(${(50 + rnd() * 30) | 0},${g | 0},${(40 + rnd() * 30) | 0},0.5)`;
      ctx.lineWidth = 1;
      const x = rnd() * S;
      const y = rnd() * S;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rnd() - 0.5) * 3, y - 2 - rnd() * 3);
      ctx.stroke();
    }
  } else if (kind === 'jaali') {
    ctx.fillStyle = '#EDEDEA';
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(52,58,66,0.85)';
    const cell = 32;
    for (let y = 0; y < S; y += cell) {
      for (let x = 0; x < S; x += cell) {
        const cx = x + cell / 2;
        const cy = y + cell / 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 9);
        ctx.lineTo(cx + 9, cy);
        ctx.lineTo(cx, cy + 9);
        ctx.lineTo(cx - 9, cy);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (kind === 'shutter') {
    const slatH = 16;
    for (let y = 0; y < S; y += slatH) {
      const shade = 226 + rnd() * 14;
      ctx.fillStyle = `rgb(${shade | 0},${shade | 0},${(shade - 3) | 0})`;
      ctx.fillRect(0, y, S, slatH);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(0, y + 1, S, 2.5);
      ctx.fillStyle = 'rgba(70,78,88,0.8)';
      ctx.fillRect(0, y + slatH - 2.5, S, 2.5);
    }
    speckle(200, 0.04);
  } else if (kind === 'hslat') {
    const slatH = 21;
    for (let y = 0; y < S; y += slatH) {
      const shade = 220 + rnd() * 22;
      ctx.fillStyle = `rgb(${shade | 0},${(shade - 3) | 0},${(shade - 8) | 0})`;
      ctx.fillRect(0, y + 2, S, slatH - 5);
      ctx.fillStyle = 'rgba(55,58,64,0.8)';
      ctx.fillRect(0, y + slatH - 3, S, 3);
    }
    speckle(250, 0.04);
  } else if (kind === 'tile') {
    const cell = 64;
    for (let y = 0; y < S; y += cell) {
      for (let x = 0; x < S; x += cell) {
        const shade = 222 + rnd() * 26;
        ctx.fillStyle = `rgb(${shade | 0},${shade | 0},${(shade - 4) | 0})`;
        ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
      }
    }
    speckle(300, 0.04);
  } else if (kind === 'shingle') {
    const rowH = 36;
    const cellW = 52;
    for (let row = 0, y = 0; y < S; row++, y += rowH) {
      const offset = row % 2 === 0 ? 0 : cellW / 2;
      for (let x = -cellW; x < S + cellW; x += cellW) {
        const shade = 208 + rnd() * 38;
        ctx.fillStyle = `rgb(${shade | 0},${(shade - 4) | 0},${(shade - 9) | 0})`;
        ctx.fillRect(x + offset + 1.5, y + 1.5, cellW - 3, rowH - 3);
        ctx.fillStyle = 'rgba(60,58,54,0.55)';
        ctx.fillRect(x + offset + 1.5, y + rowH - 5, cellW - 3, 3.5);
      }
    }
    speckle(350, 0.05);
  } else if (kind === 'rubble') {
    ctx.fillStyle = '#6E675C';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 90; i++) {
      const cx = rnd() * S;
      const cy = rnd() * S;
      const r = 14 + rnd() * 26;
      const shade = 168 + rnd() * 76;
      ctx.fillStyle = `rgb(${shade | 0},${(shade - 6) | 0},${(shade - 16) | 0})`;
      ctx.beginPath();
      const n = 6 + Math.floor(rnd() * 3);
      for (let v = 0; v < n; v++) {
        const a = (v / n) * Math.PI * 2;
        const rr = r * (0.72 + rnd() * 0.4);
        const px = cx + Math.cos(a) * rr;
        const py = cy + Math.sin(a) * rr * 0.78;
        if (v === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(70,64,55,0.8)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    speckle(400, 0.05);
  } else if (kind === 'stacked') {
    const rowH = 15;
    for (let row = 0, y = 0; y < S; row++, y += rowH) {
      let x = -rnd() * 40;
      while (x < S) {
        const len = 34 + rnd() * 62;
        const shade = 180 + rnd() * 64;
        ctx.fillStyle = `rgb(${shade | 0},${(shade - 5) | 0},${(shade - 14) | 0})`;
        ctx.fillRect(x + 1, y + 1, len - 2, rowH - 2);
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(x + 1, y + 1, len - 2, 2.5);
        x += len;
      }
      ctx.fillStyle = 'rgba(66,60,52,0.85)';
      ctx.fillRect(0, y + rowH - 1.6, S, 1.6);
    }
    speckle(300, 0.04);
  } else if (kind === 'mesh') {
    ctx.fillStyle = '#3A4149';
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(205,213,222,0.95)';
    ctx.lineWidth = 2.2;
    for (let i = -S; i < S * 2; i += 26) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + S, S);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + S, 0);
      ctx.lineTo(i, S);
      ctx.stroke();
    }
  } else if (kind === 'perforated') {
    ctx.fillStyle = '#E9EBEC';
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(48,54,62,0.9)';
    const cell = 24;
    for (let row = 0, y = cell / 2; y < S; row++, y += cell) {
      for (let x = row % 2 ? cell : cell / 2; x < S; x += cell) {
        ctx.beginPath();
        ctx.arc(x, y, 5.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    speckle(200, 0.03);
  } else if (kind === 'corrugated') {
    for (let x = 0; x < S; x += 18) {
      const grad = ctx.createLinearGradient(x, 0, x + 18, 0);
      grad.addColorStop(0, '#9AA1A9');
      grad.addColorStop(0.35, '#E8ECEF');
      grad.addColorStop(0.65, '#C3C9D0');
      grad.addColorStop(1, '#7E868F');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 18, S);
    }
    speckle(250, 0.04);
  } else if (kind === 'leaf') {
    ctx.fillStyle = '#EDEDEA';
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(52,58,66,0.88)';
    const cell = 42;
    for (let y = 0; y < S; y += cell) {
      for (let x = 0; x < S; x += cell) {
        const cx = x + cell / 2;
        const cy = y + cell / 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 15);
        ctx.quadraticCurveTo(cx + 13, cy - 2, cx, cy + 15);
        ctx.quadraticCurveTo(cx - 13, cy - 2, cx, cy - 15);
        ctx.fill();
        ctx.strokeStyle = 'rgba(237,237,234,0.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 13);
        ctx.lineTo(cx, cy + 13);
        ctx.stroke();
      }
    }
  } else if (kind === 'panelgrid') {
    for (let y = 0; y < S; y += 86) {
      for (let x = 0; x < S; x += 128) {
        const shade = 228 + rnd() * 20;
        ctx.fillStyle = `rgb(${shade | 0},${shade | 0},${(shade - 4) | 0})`;
        ctx.fillRect(x + 2.5, y + 2.5, 123, 81);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(x + 2.5, y + 2.5, 123, 3);
      }
    }
    speckle(250, 0.03);
  } else if (kind === 'cementboard') {
    ctx.fillStyle = '#ECECE8';
    ctx.fillRect(0, 0, S, S);
    speckle(1600, 0.06);
  } else if (kind === 'vwood') {
    const plankW = 32;
    for (let x = 0; x < S; x += plankW) {
      const shade = 212 + rnd() * 36;
      ctx.fillStyle = `rgb(${shade | 0},${(shade - 4) | 0},${(shade - 10) | 0})`;
      ctx.fillRect(x + 1, 0, plankW - 2, S);
      ctx.strokeStyle = 'rgba(70,48,28,0.5)';
      ctx.lineWidth = 1;
      for (let g = 0; g < 5; g++) {
        const gx = x + 4 + rnd() * (plankW - 8);
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        for (let y = 0; y <= S; y += 32) ctx.lineTo(gx + (rnd() - 0.5) * 3, y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(55,38,22,0.8)';
      ctx.fillRect(x, 0, 2, S);
    }
    speckle(250, 0.04);
  } else if (kind === 'solar') {
    ctx.fillStyle = '#D7DEE8';
    ctx.fillRect(0, 0, S, S);
    const cell = 42;
    for (let y = 0; y < S; y += cell) {
      for (let x = 0; x < S; x += cell) {
        const shade = 196 + rnd() * 34;
        ctx.fillStyle = `rgb(${(shade - 22) | 0},${(shade - 8) | 0},${shade | 0})`;
        ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
        ctx.strokeStyle = 'rgba(240,244,248,0.75)';
        ctx.lineWidth = 1.2;
        for (const fx of [0.33, 0.66]) {
          ctx.beginPath();
          ctx.moveTo(x + cell * fx, y + 3);
          ctx.lineTo(x + cell * fx, y + cell - 3);
          ctx.stroke();
        }
      }
    }
    ctx.strokeStyle = 'rgba(40,48,60,0.9)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= S; i += cell) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, S);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(S, i);
      ctx.stroke();
    }
  } else if (kind === 'motif') {
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 7;
    ctx.strokeRect(26, 26, S - 52, S - 52);
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(S / 2, 40);
    ctx.lineTo(S - 40, S / 2);
    ctx.lineTo(S / 2, S - 40);
    ctx.lineTo(40, S / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'acp') {
    for (let i = 0; i < 900; i++) {
      const y = rnd() * S;
      ctx.strokeStyle = `rgba(${(150 + rnd() * 80) | 0},${(155 + rnd() * 80) | 0},${(160 + rnd() * 80) | 0},0.16)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y + (rnd() - 0.5) * 2);
      ctx.stroke();
    }
  } else if (kind === 'laminate' || kind === 'teak') {
    const vertical = kind === 'teak';
    for (let i = 0; i < 130; i++) {
      const p0 = rnd() * S;
      const dark = rnd() > 0.35;
      ctx.strokeStyle = dark
        ? `rgba(74,48,26,${0.18 + rnd() * 0.3})`
        : `rgba(255,244,220,${0.12 + rnd() * 0.18})`;
      ctx.lineWidth = 0.8 + rnd() * 2.2;
      ctx.beginPath();
      if (vertical) {
        ctx.moveTo(p0, 0);
        for (let y = 0; y <= S; y += 32) ctx.lineTo(p0 + Math.sin(y / 90 + i) * 4, y);
      } else {
        ctx.moveTo(0, p0);
        for (let x = 0; x <= S; x += 32) ctx.lineTo(x, p0 + Math.sin(x / 90 + i) * 4);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const cx = rnd() * S;
      const cy = rnd() * S;
      ctx.strokeStyle = 'rgba(74,48,26,0.28)';
      ctx.lineWidth = 1.2;
      for (let r = 6; r < 42; r += 7) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, vertical ? r * 0.45 : r, vertical ? r : r * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    speckle(300, 0.04);
  } else if (kind === 'kota') {
    const cell = 128;
    for (let y = 0; y < S; y += cell) {
      for (let x = 0; x < S; x += cell) {
        const shade = 205 + rnd() * 34;
        ctx.fillStyle = `rgb(${(shade - 14) | 0},${(shade - 4) | 0},${shade | 0})`;
        ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
        for (let i = 0; i < 26; i++) {
          ctx.fillStyle = `rgba(90,110,120,${0.05 + rnd() * 0.1})`;
          ctx.beginPath();
          ctx.ellipse(x + rnd() * cell, y + rnd() * cell, 6 + rnd() * 22, 3 + rnd() * 9, rnd() * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    speckle(1600, 0.07);
  } else if (kind === 'concrete') {
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgba(120,124,128,${0.04 + rnd() * 0.07})`;
      ctx.beginPath();
      ctx.ellipse(rnd() * S, rnd() * S, 30 + rnd() * 90, 14 + rnd() * 40, rnd() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 24; i++) {
      const x = rnd() * S;
      ctx.strokeStyle = `rgba(100,104,108,${0.08 + rnd() * 0.1})`;
      ctx.lineWidth = 2 + rnd() * 5;
      ctx.beginPath();
      ctx.moveTo(x, rnd() * S * 0.4);
      ctx.lineTo(x + (rnd() - 0.5) * 6, S);
      ctx.stroke();
    }
    speckle(2200, 0.06);
  } else if (kind === 'granite') {
    ctx.fillStyle = '#E4E4E2';
    ctx.fillRect(0, 0, S, S);
    speckle(5200, 0.16);
    speckle(2600, 0.1, false);
  }

  // Fine high-frequency micro-grain
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < 9000; i++) {
    const v = 90 + rnd() * 150;
    ctx.fillStyle = `rgba(${v | 0},${v | 0},${v | 0},0.05)`;
    ctx.fillRect(rnd() * size, rnd() * size, 1.3, 1.3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  textureCache.set(kind, tex);
  return tex;
}

export function tiledTex(base: THREE.Texture, rx: number, ry: number): THREE.CanvasTexture {
  const t = base.clone() as THREE.CanvasTexture;
  t.repeat.set(Math.max(0.15, rx), Math.max(0.15, ry));
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

export function tiled(kind: TextureKind, rx: number, ry: number): THREE.CanvasTexture {
  return tiledTex(canvasTexture(kind), rx, ry);
}

function repeatFor(kind: TextureKind, wFt: number, hFt: number): [number, number] {
  const scale = MATERIAL_PRESETS[kind].scaleFt;
  return [Math.max(0.15, wFt / scale), Math.max(0.15, hFt / scale)];
}

function derivedMaps(kind: TextureKind): {
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const hitN = normalCache.get(kind);
  const hitR = roughnessCache.get(kind);
  if (hitN && hitR) return { normal: hitN, roughness: hitR };

  const src = canvasTexture(kind).image as HTMLCanvasElement;
  const N = 512;
  const work = document.createElement('canvas');
  work.width = N;
  work.height = N;
  const wctx = work.getContext('2d')!;
  wctx.drawImage(src, 0, 0, N, N);
  const px = wctx.getImageData(0, 0, N, N).data;

  const height = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) {
    height[i] = (px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114) / 255;
  }

  const nCanvas = document.createElement('canvas');
  nCanvas.width = N;
  nCanvas.height = N;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = N;
  rCanvas.height = N;
  const nctx = nCanvas.getContext('2d')!;
  const rctx = rCanvas.getContext('2d')!;
  const nImg = nctx.createImageData(N, N);
  const rImg = rctx.createImageData(N, N);

  const strength = 3.1;
  const at = (x: number, y: number) => height[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * N + x) * 4;
      nImg.data[i] = ((-dx * inv) * 0.5 + 0.5) * 255;
      nImg.data[i + 1] = ((dy * inv) * 0.5 + 0.5) * 255;
      nImg.data[i + 2] = (inv * 0.5 + 0.5) * 255;
      nImg.data[i + 3] = 255;
      const rough = Math.max(120, Math.min(255, 252 - (1 - height[y * N + x]) * 185));
      rImg.data[i] = rough;
      rImg.data[i + 1] = rough;
      rImg.data[i + 2] = rough;
      rImg.data[i + 3] = 255;
    }
  }
  nctx.putImageData(nImg, 0, 0);
  rctx.putImageData(rImg, 0, 0);

  const mk = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  const normal = mk(nCanvas);
  const roughness = mk(rCanvas);
  normalCache.set(kind, normal);
  roughnessCache.set(kind, roughness);
  return { normal, roughness };
}

/** Subtle architectural glass roller-wave normal map so sky reflections bend realistically. */
function getGlassWaveNormal(): THREE.CanvasTexture {
  if (glassWaveNormalCache) return glassWaveNormalCache;
  const N = 256;
  const c = document.createElement('canvas');
  c.width = N;
  c.height = N;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(N, N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const nx = Math.cos((x / N) * Math.PI * 4) * 0.08;
      const ny = Math.sin((y / N) * Math.PI * 2) * 0.08;
      const inv = 1 / Math.hypot(nx, ny, 1);
      const i = (y * N + x) * 4;
      img.data[i] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      img.data[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  glassWaveNormalCache = t;
  return t;
}

function getSharedPlasterMicro() {
  if (!sharedPlasterMicro) {
    sharedPlasterMicro = {
      bump: tiled('plaster', 3, 3),
      rough: tiledTex(derivedMaps('plaster').roughness, 3, 3),
    };
  }
  return sharedPlasterMicro;
}

// ---------------------------------------------------------------------------
// 4. User Vendor-Photo Textures (IndexedDB, Per-Project)
// ---------------------------------------------------------------------------

export interface VendorTexture {
  texture: THREE.CanvasTexture;
  tileFt: number;
  rotationDeg: number;
  roughness: number;
  version: number;
  name: string;
}

const vendorTextures = new Map<TextureKind, VendorTexture>();
let vendorVersionCounter = 0;

export const VENDOR_SLOTS: { id: string; label: string; kinds: TextureKind[] }[] = [
  { id: 'stone', label: 'Stone / stacked / rubble', kinds: ['stone', 'stacked', 'rubble'] },
  { id: 'teak', label: 'Teak / wood door + plank', kinds: ['teak', 'wood', 'vwood'] },
  { id: 'acp', label: 'ACP sheet', kinds: ['acp', 'panelgrid'] },
  { id: 'granite', label: 'Granite', kinds: ['granite'] },
  { id: 'marble', label: 'Marble', kinds: ['marble'] },
  { id: 'kota', label: 'Kota stone', kinds: ['kota'] },
  { id: 'concrete', label: 'Concrete / cement board', kinds: ['concrete', 'cementboard'] },
  { id: 'laminate', label: 'Laminate veneer', kinds: ['laminate'] },
  { id: 'brick', label: 'Brick', kinds: ['brick'] },
  { id: 'tile', label: 'Tile / terracotta', kinds: ['tile', 'terracotta'] },
  { id: 'plaster', label: 'Wall plaster / paint', kinds: ['plaster'] },
];

export function vendorTextureFromDataUrl(rec: VendorTextureRecord): Promise<VendorTexture> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const max = 1024;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(2, Math.round(img.width * scale));
      canvas.height = Math.max(2, Math.round(img.height * scale));
      const c2 = canvas.getContext('2d');
      if (!c2) {
        reject(new Error('canvas unavailable'));
        return;
      }
      c2.drawImage(img, 0, 0, canvas.width, canvas.height);
      const texture = new THREE.CanvasTexture(canvas);
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      resolve({
        texture,
        tileFt: rec.tileFt,
        rotationDeg: rec.rotationDeg,
        roughness: rec.roughness,
        version: ++vendorVersionCounter,
        name: rec.name,
      });
    };
    img.onerror = () => reject(new Error('image load failed'));
    img.src = rec.dataUrl;
  });
}

export function applyVendorRecord(rec: VendorTextureRecord, vt: VendorTexture): void {
  const slot = VENDOR_SLOTS.find((v) => v.id === rec.slot);
  if (!slot) return;
  for (const kind of slot.kinds) vendorTextures.set(kind, vt);
}

export function updateVendorSlotMeta(
  slotId: string,
  meta: { tileFt: number; rotationDeg: number; roughness: number }
): boolean {
  const slot = VENDOR_SLOTS.find((v) => v.id === slotId);
  if (!slot) return false;
  const current = vendorTextures.get(slot.kinds[0]);
  if (!current) return false;
  const updated: VendorTexture = {
    ...current,
    tileFt: meta.tileFt,
    rotationDeg: meta.rotationDeg,
    roughness: meta.roughness,
    version: ++vendorVersionCounter,
  };
  for (const kind of slot.kinds) vendorTextures.set(kind, updated);
  return true;
}

export function clearVendorSlotTextures(slotId: string): void {
  const slot = VENDOR_SLOTS.find((v) => v.id === slotId);
  if (!slot) return;
  for (const kind of slot.kinds) vendorTextures.delete(kind);
}

function vendorMaterial(
  ctx: BuildCtx,
  kind: TextureKind,
  wFt: number,
  hFt: number,
  exactHex?: string
): THREE.MeshStandardMaterial | null {
  const vendor = vendorTextures.get(kind);
  if (!vendor) return null;
  const key = `vendor|${kind}|${vendor.version}|${exactHex ?? ''}|${Math.round(wFt * 2)}x${Math.round(hFt * 2)}`;
  return mat(ctx, key, () => {
    const rx = Math.max(0.15, wFt / Math.max(0.5, vendor.tileFt));
    const ry = Math.max(0.15, hFt / Math.max(0.5, vendor.tileFt));
    const map = tiledTex(vendor.texture, rx, ry);
    map.center.set(0.5, 0.5);
    map.rotation = THREE.MathUtils.degToRad(vendor.rotationDeg);
    const bump = tiledTex(vendor.texture, rx, ry);
    bump.center.set(0.5, 0.5);
    bump.rotation = map.rotation;
    const m = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map,
      bumpMap: bump,
      bumpScale: 0.22,
      roughness: vendor.roughness,
      metalness: kind === 'acp' || kind === 'panelgrid' ? 0.3 : 0,
      envMapIntensity: kind === 'acp' || kind === 'panelgrid' ? 0.9 : 0.45,
    });
    if (exactHex) m.userData.__exactHex = exactHex;
    return m;
  }) as THREE.MeshStandardMaterial;
}

// ---------------------------------------------------------------------------
// 5. Material Cache, Stage 8 Material Library, Glass & Dusk LEDs
// ---------------------------------------------------------------------------

export function mat(
  ctx: BuildCtx,
  spec: string,
  make: () => THREE.Material
): THREE.Material {
  const hit = ctx.mats.get(spec);
  if (hit) return hit;
  const m = make();
  ctx.mats.set(spec, m);
  return m;
}

export function registerLedMaterial(
  ctx: BuildCtx,
  material: THREE.MeshStandardMaterial
): THREE.MeshStandardMaterial {
  material.userData.__archLed = true;
  if (ctx.ledMaterials && !ctx.ledMaterials.includes(material)) {
    ctx.ledMaterials.push(material);
  }
  return material;
}

export function glowMat(ctx: BuildCtx): THREE.MeshStandardMaterial {
  const m = mat(
    ctx,
    'lamp-glow',
    () =>
      new THREE.MeshStandardMaterial({
        color: '#FFC766',
        emissive: new THREE.Color('#FFB347'),
        emissiveIntensity: 1.6,
        roughness: 0.4,
      })
  ) as THREE.MeshStandardMaterial;
  return registerLedMaterial(ctx, m);
}

export function soffitLedMat(ctx: BuildCtx): THREE.MeshStandardMaterial {
  const m = mat(
    ctx,
    'soffit-glow',
    () =>
      new THREE.MeshStandardMaterial({
        color: '#FFE2B0',
        emissive: new THREE.Color('#FFB35C'),
        emissiveIntensity: 2.6,
        roughness: 0.35,
      })
  ) as THREE.MeshStandardMaterial;
  return registerLedMaterial(ctx, m);
}

const libraryTexCache = new Map<
  string,
  { map: THREE.CanvasTexture; normal: THREE.CanvasTexture; roughness: THREE.CanvasTexture }
>();

function libraryBaseTextures(materialId: string) {
  const hit = libraryTexCache.get(materialId);
  if (hit) return hit;
  const albedo = getMaterialCanvas(materialId);
  const pbr = getMaterialPbrCanvases(materialId);
  if (!albedo || !pbr) return null;
  const mk = (canvas: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const out = {
    map: mk(albedo, true),
    normal: mk(pbr.normal, false),
    roughness: mk(pbr.roughness, false),
  };
  libraryTexCache.set(materialId, out);
  return out;
}

function libraryWallMaterial(
  ctx: BuildCtx,
  assignment: FloorMaterialAssignment,
  wFt: number,
  hFt: number,
  offsetXFt = 0,
  offsetYFt = 0
): THREE.MeshStandardMaterial | null {
  const libMat = getLibraryMaterial(assignment.materialId);
  const base = libMat ? libraryBaseTextures(libMat.id) : null;
  if (!libMat || !base) return null;
  const tile = effectiveTileFt(libMat, assignment);
  const rx = Math.max(0.1, wFt / tile.widthFt);
  const ry = Math.max(0.1, hFt / tile.heightFt);
  const ox = (((offsetXFt / tile.widthFt) % 1) + 1) % 1;
  const oy = (((offsetYFt / tile.heightFt) % 1) + 1) % 1;
  const key = `libmat|${libMat.id}|${assignment.scale}|${assignment.rotationDeg}|${assignment.tintHex ?? ''}|${rx.toFixed(2)}x${ry.toFixed(2)}@${ox.toFixed(2)},${oy.toFixed(2)}`;
  return mat(ctx, key, () => {
    const clone = (t: THREE.CanvasTexture) => {
      const c = tiledTex(t, rx, ry);
      c.offset.set(ox, oy);
      c.center.set(0.5, 0.5);
      c.rotation = THREE.MathUtils.degToRad(-assignment.rotationDeg);
      return c;
    };
    const m = new THREE.MeshStandardMaterial({
      color: assignment.tintHex ?? '#FFFFFF',
      map: clone(base.map),
      normalMap: clone(base.normal),
      normalScale: new THREE.Vector2(libMat.normalStrength, libMat.normalStrength),
      roughnessMap: clone(base.roughness),
      roughness: libMat.roughness,
      metalness: 0,
      envMapIntensity: libMat.roughness < 0.45 ? 0.85 : 0.42,
    });
    m.userData.__exactHex = assignment.tintHex ?? libMat.baseHex;
    m.userData.__libraryMaterialId = libMat.id;
    return m;
  }) as THREE.MeshStandardMaterial;
}

function finishTextureKind(finish?: WallFinish): TextureKind {
  switch (finish) {
    case 'stone':
    case 'travertine':
    case 'sandstone':
    case 'kota-stone':
      return 'kota';
    case 'slate':
      return 'stone';
    case 'wooden-look':
    case 'hpl-wood':
      return 'wood';
    case 'brick':
    case 'exposed-brick':
      return 'brick';
    case 'marble':
      return 'marble';
    case 'granite':
      return 'granite';
    case 'fluted':
      return 'fluted';
    default:
      return 'plaster';
  }
}

function finishRoughness(finish?: WallFinish): number {
  switch (finish) {
    case 'wooden-look':
    case 'hpl-wood':
      return 0.65;
    case 'cement':
      return 0.95;
    case 'marble':
    case 'granite':
      return 0.35;
    case 'glass':
      return 0.12;
    default:
      return 0.9;
  }
}

export function wallMat(
  ctx: BuildCtx,
  color: string,
  finish: WallFinish | undefined,
  wFt: number,
  hFt: number,
  assignment?: FloorMaterialAssignment,
  offsetXFt = 0,
  offsetYFt = 0
): THREE.MeshStandardMaterial {
  if (assignment) {
    const lib = libraryWallMaterial(ctx, assignment, wFt, hFt, offsetXFt, offsetYFt);
    if (lib) return lib;
  }
  const kind = finishTextureKind(finish);
  const vendor = vendorMaterial(ctx, kind, wFt, hFt, color);
  if (vendor && finish !== 'glass') return vendor;
  const [rx, ry] = repeatFor(kind, wFt, hFt);
  const scale = MATERIAL_PRESETS[kind].scaleFt;
  const ox = (((offsetXFt / scale) % 1) + 1) % 1;
  const oy = (((offsetYFt / scale) % 1) + 1) % 1;
  const key = `wall|${kind}|${color}|${finishRoughness(finish)}|${rx.toFixed(2)}x${ry.toFixed(2)}@${ox.toFixed(2)},${oy.toFixed(2)}`;
  const derived = derivedMaps(kind);
  return mat(ctx, key, () => {
    const mapTex = tiled(kind, rx, ry);
    const normTex = tiledTex(derived.normal, rx, ry);
    const roughTex = tiledTex(derived.roughness, rx, ry);
    mapTex.offset.set(ox, oy);
    normTex.offset.set(ox, oy);
    roughTex.offset.set(ox, oy);
    return new THREE.MeshStandardMaterial({
      color: finish === 'glass' ? shadeHex(color, 0.75) : color,
      map: mapTex,
      normalMap: normTex,
      normalScale: new THREE.Vector2(MATERIAL_PRESETS[kind].normal, MATERIAL_PRESETS[kind].normal),
      roughnessMap: roughTex,
      roughness: finishRoughness(finish),
      metalness: 0,
      envMapIntensity: finish === 'glass' ? 0.85 : 0.42,
    });
  }) as THREE.MeshStandardMaterial;
}

export function flatMat(
  ctx: BuildCtx,
  color: string,
  roughness = 0.85,
  metalness = 0
): THREE.MeshStandardMaterial {
  return mat(ctx, `flat|${color}|${roughness}|${metalness}`, () => {
    const usePlasterMicro = roughness >= 0.78 && metalness <= 0.15;
    const micro = usePlasterMicro ? getSharedPlasterMicro() : null;
    return new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      bumpMap: micro?.bump,
      bumpScale: 0.14,
      roughnessMap: micro?.rough,
      envMapIntensity: metalness > 0.35 ? 1.15 : roughness < 0.55 ? 0.65 : 0.38,
    });
  }) as THREE.MeshStandardMaterial;
}

export function glassMat(ctx: BuildCtx): THREE.MeshStandardMaterial {
  const m = mat(
    ctx,
    'glass',
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#1E2D3A',
        transparent: true,
        opacity: 0.44,
        roughness: 0.05,
        metalness: 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        reflectivity: 0.9,
        normalMap: getGlassWaveNormal(),
        normalScale: new THREE.Vector2(0.06, 0.06),
        envMapIntensity: 1.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
  ) as THREE.MeshStandardMaterial;
  m.userData.__exactHex = '#B9CFE2';
  m.userData.__exactOpacity = 1;
  return m;
}

export function railingGlassMat(ctx: BuildCtx): THREE.MeshStandardMaterial {
  const m = mat(
    ctx,
    'railing-glass',
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#B8D4E4',
        transparent: true,
        opacity: 0.24,
        roughness: 0.08,
        metalness: 0.04,
        clearcoat: 0.9,
        clearcoatRoughness: 0.08,
        reflectivity: 0.85,
        normalMap: getGlassWaveNormal(),
        normalScale: new THREE.Vector2(0.04, 0.04),
        envMapIntensity: 1.25,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
  ) as THREE.MeshStandardMaterial;
  m.userData.__exactHex = '#DDEBF4';
  m.userData.__exactOpacity = 0.55;
  return m;
}

export function texturedMat(
  ctx: BuildCtx,
  kind: TextureKind,
  color: string,
  wFt: number,
  hFt: number,
  roughness = 0.85
): THREE.MeshStandardMaterial {
  const vendor = vendorMaterial(ctx, kind, wFt, hFt, color);
  if (vendor) return vendor;
  const [rx, ry] = repeatFor(kind, wFt, hFt);
  const derived = derivedMaps(kind);
  return mat(
    ctx,
    `tex|${kind}|${color}|${roughness}|${rx.toFixed(2)}x${ry.toFixed(2)}`,
    () =>
      new THREE.MeshStandardMaterial({
        color,
        map: tiled(kind, rx, ry),
        normalMap: tiledTex(derived.normal, rx, ry),
        normalScale: new THREE.Vector2(MATERIAL_PRESETS[kind].normal, MATERIAL_PRESETS[kind].normal),
        roughnessMap: tiledTex(derived.roughness, rx, ry),
        roughness,
        metalness: kind === 'acp' ? 0.35 : 0,
        envMapIntensity: kind === 'acp' || kind === 'marble' || kind === 'granite' ? 0.9 : 0.45,
      })
  ) as THREE.MeshStandardMaterial;
}

export function claddingMatFor(ctx: BuildCtx, el: FacadeElement): THREE.Material {
  const k = el.kind;
  const wFt = el.widthInches * IN;
  const hFt = el.heightInches * IN;
  const mf = el.materialFinish;
  if (mf) {
    if (mf.includes('wood') || mf.includes('hpl'))
      return texturedMat(ctx, 'vwood', customColor(el, WOOD_COLOR), wFt, hFt, 0.7);
    if (mf.includes('brick'))
      return texturedMat(ctx, 'brick', customColor(el, '#B55D45'), wFt, hFt, 0.9);
    if (mf.includes('kota'))
      return texturedMat(ctx, 'kota', customColor(el, '#7E8B8F'), wFt, hFt, 0.6);
    if (mf.includes('stone') || mf.includes('travertine') || mf.includes('sandstone'))
      return texturedMat(ctx, 'stone', customColor(el, '#CFC8BC'), wFt, hFt, 0.85);
    if (mf.includes('granite'))
      return texturedMat(ctx, 'granite', customColor(el, '#6B7280'), wFt, hFt, 0.4);
    if (mf.includes('marble'))
      return texturedMat(ctx, 'marble', customColor(el, '#E8E8E6'), wFt, hFt, 0.35);
    if (mf.includes('glass'))
      return flatMat(ctx, customColor(el, GLASS_COLOR), 0.15, 0.1);
  }
  if (k === 'random-rubble-stone-panel')
    return texturedMat(ctx, 'rubble', customColor(el, '#CFC8BC'), wFt, hFt, 0.92);
  if (k === 'stacked-stone-panel')
    return texturedMat(ctx, 'stacked', customColor(el, '#C9BFA9'), wFt, hFt, 0.9);
  if (k === 'granite-panel')
    return texturedMat(ctx, 'granite', customColor(el, '#6B7280'), wFt, hFt, 0.45);
  if (k === 'acp-panel') return flatMat(ctx, customColor(el, '#B0B8C2'), 0.38, 0.35);
  if (k === 'kota-stone-panel') return flatMat(ctx, customColor(el, '#7A8B7E'), 0.6);
  if (k === 'concrete-board-panel') return flatMat(ctx, customColor(el, '#B7BDC2'), 0.9);
  if (k === 'cement-texture-panel') return flatMat(ctx, customColor(el, '#A6ABB0'), 0.95);
  if (k === 'leaf-jaali-screen') return flatMat(ctx, customColor(el, '#EDEDEA'), 0.9);
  if (k === 'metal-mesh-panel') return flatMat(ctx, customColor(el, '#8A94A3'), 0.55, 0.4);
  if (k === 'laminate-panel')
    return texturedMat(ctx, 'laminate', customColor(el, WOOD_COLOR), wFt, hFt, 0.5);
  if (k === 'wood-plank-cladding')
    return texturedMat(ctx, 'vwood', customColor(el, WOOD_COLOR), wFt, hFt, 0.68);
  if (k === 'wpc-wood-panel') return flatMat(ctx, customColor(el, '#9C6639'), 0.75);
  if (k === 'vertical-groove-panel') return flatMat(ctx, customColor(el, '#F4EFE4'), 0.85);
  if (k.includes('wood') || k.includes('hpl') || k.includes('wpc'))
    return texturedMat(ctx, 'vwood', customColor(el, WOOD_COLOR), wFt, hFt, 0.7);
  if (k.includes('brick') && !k.includes('jaali'))
    return texturedMat(ctx, 'brick', customColor(el, '#B55D45'), wFt, hFt, 0.9);
  if (k.includes('terracotta') && !k.includes('jaali'))
    return flatMat(ctx, customColor(el, '#B55D45'), 0.85);
  if (k.includes('marble'))
    return texturedMat(ctx, 'marble', customColor(el, '#E8E8E6'), wFt, hFt, 0.4);
  if (k.includes('fluted')) return flatMat(ctx, customColor(el, '#CBBFA9'), 0.85);
  if (k.includes('horizontal-slat') || k.includes('horizontal-groove'))
    return flatMat(ctx, customColor(el, '#E8E4DA'), 0.85);
  if (k.includes('tile')) return flatMat(ctx, customColor(el, '#DCCEB8'), 0.6);
  if (k.includes('shingle'))
    return texturedMat(ctx, 'shingle', customColor(el, '#8A7A68'), wFt, hFt, 0.9);
  if (k.includes('jaali')) return flatMat(ctx, customColor(el, '#EDEDEA'), 0.9);
  if (k === 'sandstone-panel') return flatMat(ctx, customColor(el, '#C9A479'), 0.85);
  if (k === 'travertine-stone-panel') return flatMat(ctx, customColor(el, '#DDD1BC'), 0.85);
  if (k.includes('stone') || k.includes('kota') || k.includes('stacked'))
    return texturedMat(ctx, 'stone', customColor(el, '#CFC8BC'), wFt, hFt, 0.85);
  if (k.includes('acp') || k.includes('metal') || k.includes('laminate'))
    return flatMat(ctx, customColor(el, '#9AA3AD'), 0.4, 0.6);
  if (k.includes('cement') || k.includes('concrete'))
    return texturedMat(ctx, 'plaster', customColor(el, '#C9C9C4'), wFt, hFt, 0.95);
  return flatMat(ctx, customColor(el, DEFAULT_WALL_COLOR), 0.9);
}

// ---------------------------------------------------------------------------
// 6. Scene Graph, Floor Lookups & Beveled Geometry Primitives
// ---------------------------------------------------------------------------

const EXTRA_LINE_NAMES = new Set([
  'PanelJoint', 'PanelJointV', 'PanelJointH', 'PanelBevelTop', 'PanelBevelBottom',
  'PanelBevelSide', 'TopFlashing', 'StarterTrack', 'PanelFixingScrew', 'CarrierChannel',
  'SlabDripGroove', 'SlabControlJoint', 'SlabSideDripGroove', 'SlabSideControlJoint',
  'SlabTopBevel', 'SlabEdgeTrim', 'PlinthDripGroove', 'PlinthSideDripGroove',
  'CopingDripGroove', 'CopingJoint', 'CopingBevel', 'CopingSideDripGroove',
  'CopingSideJoint', 'CopingGroove', 'WallControlJoint', 'CapitalDripGroove',
  'CorniceDripGroove', 'DentilDripGroove', 'CoveDripGroove', 'DripGroove',
  'ControlJoint', 'BandBevel', 'SillDripGroove', 'BaySillDrip', 'BayFlashing',
  'StoneBevel', 'DrainageSlot', 'GlazingBead', 'SiliconeJoint', 'GlassSiliconeJoint',
  'PlanterTileJoint', 'PillarStoneJoint', 'PillarCapDrip', 'FinJoint',
  'CorbelRowShadowGroove', 'ShadowGroove', 'RevealLine', 'BalconyFloorTiles',
  'LawnStripe', 'SideLawnStripe', 'AnchorBolt', 'WeldCollar', 'DownpipeClamp',
  'PipeStrap', 'StripEdge', 'SoffitRib', 'GrooveJoint', 'BrickMortarCourse',
  'SashStile', 'SashRail', 'SashBottomRail', 'TopTrack', 'BottomTrack', 'SashRoller',
  'CasementHinge', 'Hinge', 'SillEndCap', 'GlassClamp', 'BasePlate', 'PanelMoulding',
]);

export function addObj(ctx: BuildCtx, obj: THREE.Object3D): THREE.Object3D {
  if (obj.name && EXTRA_LINE_NAMES.has(obj.name)) return obj;
  (ctx.currentGroup ?? ctx.group).add(obj);
  return obj;
}

export function withGroup<T>(ctx: BuildCtx, name: string, fn: () => T): T {
  const prev = ctx.currentGroup;
  const g = new THREE.Group();
  g.name = name;
  (prev ?? ctx.group).add(g);
  ctx.currentGroup = g;
  try {
    return fn();
  } finally {
    ctx.currentGroup = prev;
  }
}

export function box(
  ctx: BuildCtx,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  opts?: {
    cast?: boolean;
    receive?: boolean;
    parent?: THREE.Group;
    name?: string;
    bevel?: boolean;
  }
): THREE.Mesh {
  const sw = Math.max(0.01, w);
  const sh = Math.max(0.01, h);
  const sd = Math.max(0.01, d);
  const useBevel =
    opts?.bevel !== false && !material.transparent && Math.min(sw, sh, sd) >= 0.1;
  const m = new THREE.Mesh(useBevel ? UNIT_BEVEL_BOX : UNIT_SHARP_BOX, material);
  m.position.set(x + w / 2, y + h / 2, z + d / 2);
  m.scale.set(sw, sh, sd);
  m.castShadow = opts?.cast ?? true;
  m.receiveShadow = opts?.receive ?? true;
  if (opts?.name) m.name = opts.name;
  if (opts?.parent) {
    if (!m.name || !EXTRA_LINE_NAMES.has(m.name)) opts.parent.add(m);
  } else {
    addObj(ctx, m);
  }
  return m;
}

export function cylinder(
  ctx: BuildCtx,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  rTop: number,
  rBottom: number,
  h: number,
  radial = 20,
  opts?: {
    rotX?: number;
    rotZ?: number;
    cast?: boolean;
    receive?: boolean;
    name?: string;
  }
): THREE.Mesh {
  const isUniform = Math.abs(rTop - rBottom) < 1e-4;
  let m: THREE.Mesh;
  if (isUniform) {
    m = new THREE.Mesh(radial <= 14 ? UNIT_CYL12 : UNIT_CYL20, material);
    m.scale.set(Math.max(0.005, rTop), Math.max(0.01, h), Math.max(0.005, rTop));
  } else {
    m = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBottom, h, Math.min(radial, 16)),
      material
    );
  }
  const isCentered = Boolean(opts?.rotZ || (opts?.rotX && Math.abs(opts.rotX) > 0.5));
  m.position.set(x, isCentered ? y : y + h / 2, z);
  if (opts?.rotX) m.rotation.x = opts.rotX;
  if (opts?.rotZ) m.rotation.z = opts.rotZ;
  m.castShadow = opts?.cast ?? true;
  m.receiveShadow = opts?.receive ?? true;
  if (opts?.name) m.name = opts.name;
  addObj(ctx, m);
  return m;
}

export function sphere(
  ctx: BuildCtx,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  r: number,
  name?: string
): THREE.Mesh {
  const m = new THREE.Mesh(UNIT_SPHERE, material);
  m.position.set(x, y, z);
  m.scale.setScalar(Math.max(0.01, r));
  m.castShadow = true;
  m.receiveShadow = true;
  if (name) m.name = name;
  addObj(ctx, m);
  return m;
}

export function barBetween(
  ctx: BuildCtx,
  material: THREE.Material,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  z: number,
  thick = 0.09,
  depth = 0.09,
  name?: string
): THREE.Mesh {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const m = box(ctx, material, 0, 0, z, len, thick, depth, {
    cast: false,
    bevel: false,
    name,
  });
  m.position.set((x1 + x2) / 2, (y1 + y2) / 2, z + depth / 2);
  m.rotation.z = Math.atan2(y2 - y1, x2 - x1);
  return m;
}

export function barBetween3D(
  ctx: BuildCtx,
  material: THREE.Material,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  thick = 0.09,
  name?: string
): THREE.Mesh {
  const a = new THREE.Vector3(x1, y1, z1);
  const b = new THREE.Vector3(x2, y2, z2);
  const len = a.distanceTo(b);
  const m = box(ctx, material, 0, 0, 0, len, thick, thick, {
    cast: false,
    bevel: false,
    name,
  });
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), b.sub(a).normalize());
  return m;
}

export function extrudeShape(
  ctx: BuildCtx,
  material: THREE.Material,
  shape: THREE.Shape,
  x: number,
  y: number,
  z: number,
  depth: number,
  name?: string,
  curveSegments = 12
): THREE.Mesh {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments,
  });
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (name) m.name = name;
  addObj(ctx, m);
  return m;
}

export function archShape(w: number, h: number): THREE.Shape {
  const r = Math.min(w / 2, h);
  const springY = Math.max(0, h - r);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(w, 0);
  shape.lineTo(w, springY);
  shape.absarc(w / 2, springY, r, 0, Math.PI, false);
  shape.lineTo(0, 0);
  return shape;
}

export function archRingShape(w: number, h: number, t: number): THREE.Shape {
  const shape = archShape(w, h);
  const iw = w - t * 2;
  const ih = h - t;
  const r = Math.min(iw / 2, ih);
  const springY = Math.max(0, ih - r);
  const hole = new THREE.Path();
  hole.moveTo(t, 0);
  hole.lineTo(t + iw, 0);
  hole.lineTo(t + iw, springY);
  hole.absarc(t + iw / 2, springY, r, 0, Math.PI, false);
  hole.lineTo(t, 0);
  shape.holes.push(hole);
  return shape;
}

export function archSpandrelShape(w: number, h: number): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(w, 0);
  shape.lineTo(w, h);
  shape.lineTo(0, h);
  shape.closePath();
  const r = Math.min(w / 2, h);
  const springY = Math.max(0, h - r);
  const hole = new THREE.Path();
  hole.moveTo(0, 0);
  hole.lineTo(w, 0);
  hole.lineTo(w, springY);
  hole.absarc(w / 2, springY, r, 0, Math.PI, false);
  hole.lineTo(0, 0);
  shape.holes.push(hole);
  return shape;
}

export function roundSpandrelShape(w: number, h: number): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(w, 0);
  shape.lineTo(w, h);
  shape.lineTo(0, h);
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(w / 2, h / 2, Math.min(w, h) / 2, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return shape;
}

// ---------------------------------------------------------------------------
// 7. Floor Lookups, Fenestra, Plants & Element Naming
// ---------------------------------------------------------------------------

export function fenestraOn(ctx: BuildCtx): boolean {
  return ctx.fenestra !== false;
}

export function plantsOn(ctx: BuildCtx): boolean {
  return ctx.plants !== false;
}

export function addFenestra(
  ctx: BuildCtx,
  el: FacadeElement,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  style: FenestraStyle,
  drapeColor?: string
): THREE.Mesh {
  const pane = createFenestraPane({
    widthFt: Math.max(0.2, w),
    heightFt: Math.max(0.2, h),
    style,
    drapeColor: drapeColor ?? el.secondaryColor ?? '#C9A27E',
    seed: fenestraSeed(el.id, el.xInches, el.yInches),
  });
  pane.position.set(x + w / 2, y + h / 2, z);
  addObj(ctx, pane);
  return pane;
}

export function hasCurtainOverlay(ctx: BuildCtx, el: FacadeElement): boolean {
  return (ctx.elements ?? []).some((o) => {
    if (o.kind !== 'curtain-interior') return false;
    const ox =
      Math.min(el.xInches + el.widthInches, o.xInches + o.widthInches) -
      Math.max(el.xInches, o.xInches);
    const oy =
      Math.min(el.yInches + el.heightInches, o.yInches + o.heightInches) -
      Math.max(el.yInches, o.yInches);
    return ox > el.widthInches * 0.4 && oy > el.heightInches * 0.4;
  });
}

export function addPlant(
  ctx: BuildCtx,
  plant: THREE.Group,
  x: number,
  y: number,
  z: number
): void {
  plant.position.set(x, y, z);
  addObj(ctx, plant);
}

export function shrub(
  ctx: BuildCtx,
  x: number,
  y: number,
  z: number,
  r: number
): void {
  if (plantsOn(ctx)) {
    addPlant(ctx, buildShrubPlant(r, Math.round(x * 31 + z * 57 + r * 101)), x, y, z);
    return;
  }
  const mats = ['#2F5D2E', '#3E7C3A', '#558F43', '#6FA855'].map((c) => flatMat(ctx, c, 0.98));
  const rnd = mulberry(Math.round((x * 31 + z * 57 + r * 101) * 10));
  const core = sphere(ctx, mats[0], x, y, z, r, 'Shrub');
  core.scale.set(1.15, 0.82, 1.05);
  for (let i = 0; i < 9; i++) {
    const a = rnd() * Math.PI * 2;
    const d = r * (0.45 + rnd() * 0.55);
    const s = sphere(
      ctx,
      mats[1 + (i % 3)],
      x + Math.cos(a) * d,
      y + (rnd() - 0.25) * r * 0.7,
      z + Math.sin(a) * d * 0.8,
      r * (0.34 + rnd() * 0.26),
      'ShrubLeafCluster'
    );
    s.scale.set(1.15, 0.78, 1);
    s.rotation.y = a;
  }
}

export function floorColorAt(ctx: BuildCtx, yFt: number): string {
  const { model, floorColors } = ctx;
  for (let i = model.floors.length - 1; i >= 0; i--) {
    if (yFt * 12 >= model.floors[i].floorLevelInches) {
      return floorColors[i] ?? DEFAULT_WALL_COLOR;
    }
  }
  return floorColors[0] ?? DEFAULT_WALL_COLOR;
}

export function floorFinishAt(ctx: BuildCtx, yFt: number): WallFinish | undefined {
  const { model, floorFinishes } = ctx;
  if (!floorFinishes) return undefined;
  for (let i = model.floors.length - 1; i >= 0; i--) {
    if (yFt * 12 >= model.floors[i].floorLevelInches) return floorFinishes[i];
  }
  return floorFinishes[0];
}

export function floorMaterialAt(
  ctx: BuildCtx,
  yFt: number
): FloorMaterialAssignment | undefined {
  const { model, floorMaterials } = ctx;
  if (!floorMaterials) return undefined;
  for (let i = model.floors.length - 1; i >= 0; i--) {
    if (yFt * 12 >= model.floors[i].floorLevelInches) return floorMaterials[i];
  }
  return floorMaterials[0];
}

function floorLabelFor(ctx: BuildCtx, yFt: number): string {
  const { model } = ctx;
  let idx = 0;
  for (let i = 0; i < model.floors.length; i++) {
    if (yFt * 12 >= model.floors[i].floorLevelInches) idx = i;
  }
  return FLOOR_LABELS[idx] ?? `F${idx}`;
}

export function elementGroupName(
  ctx: BuildCtx,
  el: FacadeElement,
  index: number
): string {
  const category = ELEMENT_CATEGORY_BY_KIND[el.kind];
  const label =
    category === 'windows'
      ? 'Window'
      : category === 'doors'
        ? 'Door'
        : category === 'balconies'
          ? 'Balcony'
          : category === 'railings-parapet'
            ? 'Railing'
            : category === 'cladding-panels'
              ? 'Cladding'
              : category === 'structural-projections'
                ? 'Structure'
                : category === 'roof-terrace'
                  ? 'Roof'
                  : category === 'gates-compound'
                    ? 'GateCompound'
                    : 'Extra';
  const floor = floorLabelFor(ctx, el.yInches * IN);
  const safeKind = el.kind.replace(/[^a-z0-9]+/gi, '-');
  return `${label}_${floor}_${String(index + 1).padStart(2, '0')}_${safeKind}`;
}

// ---------------------------------------------------------------------------
// 8. Setback-Aware Z-Planes, Analytic Opening Cutouts, Jaali & Louvers
// ---------------------------------------------------------------------------

function baseWallZFor(
  model: ElevationModel | undefined,
  depth: number,
  yInches: number,
  heightInches: number
): number {
  if (!model || model.floors.length === 0) return depth;
  const midY = yInches + heightInches * 0.5;
  for (let i = model.floors.length - 1; i >= 0; i--) {
    if (midY >= model.floors[i].floorLevelInches) {
      return depth - model.floors[i].frontSetbackInches * IN;
    }
  }
  return depth - (model.floors[0]?.frontSetbackInches ?? 0) * IN;
}

export function computeFaceZ(
  elements: readonly FacadeElement[],
  depth: number,
  frontModel?: ElevationModel
): Map<string, number> {
  const faceZ = new Map<string, number>();
  const surfaces: (OpeningRect & { zFront: number })[] = [];
  for (const el of elements) {
    const baseZ = baseWallZFor(frontModel, depth, el.yInches, el.heightInches);
    const cat = ELEMENT_CATEGORY_BY_KIND[el.kind];
    if (cat === 'cladding-panels' || cat === 'structural-projections') {
      faceZ.set(el.id, baseZ);
      surfaces.push({
        x0: el.xInches * IN,
        y0: el.yInches * IN,
        x1: (el.xInches + el.widthInches) * IN,
        y1: (el.yInches + el.heightInches) * IN,
        zFront: baseZ + elementDepthFt(el),
      });
    } else {
      const x0 = el.xInches * IN;
      const y0 = el.yInches * IN;
      const x1 = x0 + el.widthInches * IN;
      const y1 = y0 + el.heightInches * IN;
      let z = baseZ;
      for (const sf of surfaces) {
        if (x0 < sf.x1 && x1 > sf.x0 && y0 < sf.y1 && y1 > sf.y0) {
          z = Math.max(z, sf.zFront);
        }
      }
      faceZ.set(el.id, z);
    }
  }
  return faceZ;
}

const SCREEN_OPENING_KINDS = new Set<string>([
  'jaali-screen',
  'diamond-jaali-panel',
  'leaf-jaali-screen',
  'brick-jaali-panel',
  'sandstone-jaali-panel',
  'metal-mesh-panel',
  'ventilator-block',
]);

const PROJECTING_WINDOW_KINDS = new Set<string>([
  'box-bay-window',
  'square-bay-window',
  'oriel-window',
  'corner-l-window',
  'corner-window-wrap',
  'skylight-window',
]);

export function isOpeningElement(el: FacadeElement): boolean {
  if (el.kind === 'recessed-balcony') return true;
  if (SCREEN_OPENING_KINDS.has(el.kind)) return true;
  const cat = ELEMENT_CATEGORY_BY_KIND[el.kind];
  if (cat !== 'windows' && cat !== 'doors') return false;
  if (PROJECTING_WINDOW_KINDS.has(el.kind)) return false;
  return true;
}

export function computeOpenings(elements: readonly FacadeElement[]): OpeningRect[] {
  return elements.filter(isOpeningElement).map((el) => ({
    x0: el.xInches * IN,
    y0: el.yInches * IN,
    x1: (el.xInches + el.widthInches) * IN,
    y1: (el.yInches + el.heightInches) * IN,
  }));
}

export function computeOpeningIds(elements: readonly FacadeElement[]): Set<string> {
  return new Set(elements.filter(isOpeningElement).map((el) => el.id));
}

export function faceZFor(ctx: BuildCtx, el: FacadeElement): number {
  return ctx.faceZ.get(el.id) ?? ctx.depth;
}

export function isHoled(ctx: BuildCtx, el: FacadeElement): boolean {
  return ctx.openingIds ? ctx.openingIds.has(el.id) : faceZFor(ctx, el) === ctx.depth;
}

export function buildSpandrel(
  ctx: BuildCtx,
  el: FacadeElement,
  shape: THREE.Shape,
  name: string
): void {
  const D = ctx.depth;
  const F = faceZFor(ctx, el);
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const wallMaterial = wallMat(
    ctx,
    floorColorAt(ctx, y0 + h / 2),
    floorFinishAt(ctx, y0 + h / 2),
    w,
    h
  );
  const zBack = D - SKIN_FT;
  extrudeShape(ctx, wallMaterial, shape, x0, y0, zBack, Math.max(0.1, F - zBack), name);
}

export function panelOpeningRects(ctx: BuildCtx, el: FacadeElement): OpeningRect[] {
  const els = ctx.elements ?? [];
  const idx = els.findIndex((e) => e.id === el.id);
  const side = el.side ?? 'front';
  const px0 = el.xInches * IN;
  const py0 = el.yInches * IN;
  const px1 = px0 + el.widthInches * IN;
  const py1 = py0 + el.heightInches * IN;
  return els
    .slice(idx + 1)
    .filter(
      (o) =>
        (o.side ?? 'front') === side &&
        isOpeningElement(o) &&
        o.xInches * IN < px1 &&
        (o.xInches + o.widthInches) * IN > px0 &&
        o.yInches * IN < py1 &&
        (o.yInches + o.heightInches) * IN > py0
    )
    .map((o) => ({
      x0: o.xInches * IN,
      y0: o.yInches * IN,
      x1: (o.xInches + o.widthInches) * IN,
      y1: (o.yInches + o.heightInches) * IN,
    }));
}

export function panelSlab(
  ctx: BuildCtx,
  material: THREE.Material,
  el: FacadeElement,
  x0: number,
  y0: number,
  z0: number,
  w: number,
  h: number,
  depth: number,
  name: string
): void {
  const rects = panelOpeningRects(ctx, el)
    .map((r) => ({
      x0: Math.max(x0, r.x0),
      y0: Math.max(y0, r.y0),
      x1: Math.min(x0 + w, r.x1),
      y1: Math.min(y0 + h, r.y1),
    }))
    .filter((r) => r.x1 > r.x0 + 0.01 && r.y1 > r.y0 + 0.01);

  if (rects.length === 0) {
    box(ctx, material, x0, y0, z0, w, h, depth, { name });
    return;
  }

  const ys = [...new Set([y0, y0 + h, ...rects.flatMap((r) => [r.y0, r.y1])])].sort(
    (a, b) => a - b
  );
  for (let i = 0; i < ys.length - 1; i++) {
    const ya = ys[i];
    const yb = ys[i + 1];
    if (yb - ya < 0.01) continue;
    const covered = rects
      .filter((r) => r.y0 <= ya + 0.01 && r.y1 >= yb - 0.01)
      .map((r) => [r.x0, r.x1] as const)
      .sort((a, b) => a[0] - b[0]);
    let cx = x0;
    const fill = (fx0: number, fx1: number) => {
      if (fx1 - fx0 > 0.01) {
        box(ctx, material, fx0, ya, z0, fx1 - fx0, yb - ya, depth, { bevel: false, name });
      }
    };
    for (const [rx0, rx1] of covered) {
      fill(cx, rx0);
      cx = Math.max(cx, rx1);
    }
    fill(cx, x0 + w);
  }
}

export function subtractIntervals(
  a: number,
  b: number,
  holes: readonly (readonly [number, number])[]
): [number, number][] {
  let segs: [number, number][] = [[a, b]];
  for (const [h0, h1] of holes) {
    const next: [number, number][] = [];
    for (const [s0, s1] of segs) {
      if (h1 <= s0 || h0 >= s1) {
        next.push([s0, s1]);
        continue;
      }
      if (h0 > s0) next.push([s0, h0]);
      if (h1 < s1) next.push([h1, s1]);
    }
    segs = next;
  }
  return segs.filter(([s0, s1]) => s1 - s0 > 0.02);
}

/** Real see-through perforated screen geometry (bars/leaves/holes only, no backing plate). */
export function perforatedPanel(
  ctx: BuildCtx,
  x0: number,
  y0: number,
  z: number,
  w: number,
  h: number,
  pattern:
    | 'diamond'
    | 'diamond-panel'
    | 'leaf'
    | 'brick'
    | 'sandstone'
    | 'breeze'
    | 'mesh'
    | 'perforated'
    | 'vbars',
  color: string,
  frameColor = color,
  depth = 0.22,
  centreDiamonds = true
): void {
  const latticeMat = flatMat(ctx, color, 0.72, pattern === 'mesh' ? 0.55 : 0.08);
  const frameMat = flatMat(ctx, frameColor, 0.68, 0.08);
  const ft = Math.max(0.12, Math.min(0.3, Math.min(w, h) * 0.055));

  box(ctx, frameMat, x0, y0 + h - ft, z, w, ft, depth, { name: 'JaaliFrame' });
  box(ctx, frameMat, x0, y0, z, w, ft, depth, { name: 'JaaliFrame' });
  box(ctx, frameMat, x0, y0 + ft, z, ft, h - ft * 2, depth, { name: 'JaaliFrame' });
  box(ctx, frameMat, x0 + w - ft, y0 + ft, z, ft, h - ft * 2, depth, { name: 'JaaliFrame' });

  const ix = x0 + ft;
  const iy = y0 + ft;
  const iw = Math.max(0.2, w - ft * 2);
  const ih = Math.max(0.2, h - ft * 2);

  if (pattern === 'diamond-panel') {
    const it = 0.045;
    const iz = z + depth;
    box(ctx, frameMat, ix, iy + ih - it, iz, iw, it, 0.04, { cast: false, bevel: false, name: 'JaaliInnerFrame' });
    box(ctx, frameMat, ix, iy, iz, iw, it, 0.04, { cast: false, bevel: false, name: 'JaaliInnerFrame' });
    box(ctx, frameMat, ix, iy, iz, it, ih, 0.04, { cast: false, bevel: false, name: 'JaaliInnerFrame' });
    box(ctx, frameMat, ix + iw - it, iy, iz, it, ih, 0.04, { cast: false, bevel: false, name: 'JaaliInnerFrame' });
  }

  const clip = (x1: number, y1: number, x2: number, y2: number) => {
    let t0 = 0;
    let t1 = 1;
    const dx = x2 - x1;
    const dy = y2 - y1;
    for (const [p, q] of [
      [-dx, x1 - ix],
      [dx, ix + iw - x1],
      [-dy, y1 - iy],
      [dy, iy + ih - y1],
    ] as const) {
      if (Math.abs(p) < 1e-9) {
        if (q < 0) return null;
      } else {
        const r = q / p;
        if (p < 0) {
          if (r > t1) return null;
          if (r > t0) t0 = r;
        } else {
          if (r < t0) return null;
          if (r < t1) t1 = r;
        }
      }
    }
    return [x1 + dx * t0, y1 + dy * t0, x1 + dx * t1, y1 + dy * t1] as const;
  };

  if (pattern === 'diamond' || pattern === 'diamond-panel' || pattern === 'mesh') {
    const cell = pattern === 'mesh' ? 0.43 : pattern === 'diamond-panel' ? 1 : 0.75;
    const cols = Math.max(1, Math.min(pattern === 'mesh' ? 28 : 10, Math.round(iw / cell)));
    const rows = Math.max(
      1,
      Math.min(pattern === 'mesh' ? 28 : 20, Math.round(ih / (pattern === 'diamond-panel' ? 0.83 : cell)))
    );
    const cw = iw / cols;
    const ch = ih / rows;
    const thick = pattern === 'mesh' ? 0.035 : Math.max(0.07, Math.min(cw, ch) * 0.17);
    for (let k = -rows; k <= cols + rows; k++) {
      for (const seg of [
        clip(ix + k * cw, iy, ix + (k + rows) * cw, iy + ih),
        clip(ix + k * cw, iy + ih, ix + (k + rows) * cw, iy),
      ]) {
        if (!seg) continue;
        const bar = barBetween(
          ctx,
          latticeMat,
          seg[0],
          seg[1],
          seg[2],
          seg[3],
          z + depth * 0.25,
          thick,
          depth * 0.55,
          'JaaliLatticeBar'
        );
        bar.castShadow = true;
      }
    }
    if (pattern !== 'mesh' && centreDiamonds) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = ix + (c + 0.5) * cw;
          const cy = iy + (r + 0.5) * ch;
          const rw = cw * 0.16;
          const rh = ch * 0.16;
          const shape = new THREE.Shape();
          shape.moveTo(0, rh);
          shape.lineTo(rw, 0);
          shape.lineTo(0, -rh);
          shape.lineTo(-rw, 0);
          shape.closePath();
          extrudeShape(ctx, latticeMat, shape, cx, cy, z + depth * 0.2, depth * 0.6, 'JaaliCentreDiamond');
        }
      }
    }
    return;
  }

  if (pattern === 'vbars') {
    const n = Math.max(4, Math.round(iw / 0.42));
    for (let i = 0; i < n; i++) {
      box(ctx, latticeMat, ix + ((i + 0.5) * iw) / n - 0.045, iy, z + depth * 0.25, 0.09, ih, depth * 0.55, {
        bevel: false,
        name: 'JaaliVerticalBar',
      });
    }
    box(ctx, latticeMat, ix, iy + ih / 2 - 0.04, z + depth * 0.2, iw, 0.08, depth * 0.4, {
      cast: false,
      bevel: false,
      name: 'JaaliMidRail',
    });
    return;
  }

  if (pattern === 'leaf') {
    const cols = Math.max(1, Math.min(8, Math.round(iw / 1.08)));
    const rows = Math.max(2, Math.min(16, Math.round(ih / 1.08)));
    const cw = iw / cols;
    const ch = ih / rows;
    for (let c = 0; c < cols; c++) {
      box(ctx, latticeMat, ix + (c + 0.5) * cw - 0.035, iy, z + depth * 0.3, 0.07, ih, depth * 0.45, {
        bevel: false,
        name: 'LeafJaaliStem',
      });
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const mx = ix + (c + 0.5) * cw;
        const base = iy + r * ch + ch * 0.14;
        const tip = iy + r * ch + ch * 0.84;
        const reach = cw * 0.48;
        for (const dir of [-1, 1]) {
          const shape = new THREE.Shape();
          shape.moveTo(0, 0);
          shape.quadraticCurveTo(dir * reach * 0.86, (tip - base) * 0.34, dir * reach, tip - base);
          shape.quadraticCurveTo(dir * reach * 0.16, (tip - base) * 0.86, 0, 0);
          extrudeShape(ctx, latticeMat, shape, mx, base, z + depth * 0.25, depth * 0.5, 'LeafJaaliLeaf');
        }
      }
    }
    return;
  }

  // brick / sandstone / breeze / perforated: extruded slab with real through-holes
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(iw, 0);
  shape.lineTo(iw, ih);
  shape.lineTo(0, ih);
  shape.closePath();

  if (pattern === 'perforated') {
    const step = 0.5;
    const rad = 0.09;
    let rowI = 0;
    for (let yy = step / 2; yy < ih; yy += step, rowI++) {
      for (let xx = step / 2 + (rowI % 2) * (step / 2); xx < iw; xx += step) {
        const hole = new THREE.Path();
        hole.absarc(xx, yy, rad, 0, Math.PI * 2, true);
        shape.holes.push(hole);
      }
    }
  } else {
    const cols =
      pattern === 'sandstone'
        ? Math.max(1, Math.min(6, Math.round(iw / 1.5)))
        : pattern === 'breeze'
          ? Math.max(2, Math.min(10, Math.round(iw / 0.75)))
          : Math.max(2, Math.min(8, Math.round(iw)));
    const rows =
      pattern === 'sandstone'
        ? Math.max(2, Math.min(10, Math.round(ih / 2)))
        : pattern === 'breeze'
          ? Math.max(2, Math.min(10, Math.round(ih / 0.75)))
          : Math.max(3, Math.min(14, Math.round(ih)));
    const cw = iw / cols;
    const ch = ih / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = (c + 0.5) * cw;
        const cy = (r + 0.5) * ch;
        const rx = cw * 0.33;
        const ry = ch * 0.33;
        const hole = new THREE.Path();
        hole.moveTo(cx, cy + ry);
        hole.lineTo(cx + rx, cy);
        hole.lineTo(cx, cy - ry);
        hole.lineTo(cx - rx, cy);
        hole.closePath();
        shape.holes.push(hole);
      }
    }
  }
  extrudeShape(
    ctx,
    latticeMat,
    shape,
    ix,
    iy,
    z,
    depth,
    pattern === 'perforated' ? 'PerforatedSheetRealHoles' : 'JaaliPerforatedSlab'
  );
}

/** Real angled louver blades with open air gaps between them. */
export function louverPanel(
  ctx: BuildCtx,
  x0: number,
  y0: number,
  z: number,
  w: number,
  h: number,
  color: string,
  depth = 0.24
): void {
  const bladeMat = flatMat(ctx, color, 0.6, 0.35);
  const frameMat = flatMat(ctx, shadeHex(color, 0.78), 0.55, 0.4);
  box(ctx, frameMat, x0, y0 + h - 0.12, z, w, 0.12, depth, { name: 'LouverFrame' });
  box(ctx, frameMat, x0, y0, z, w, 0.12, depth, { name: 'LouverFrame' });
  box(ctx, frameMat, x0, y0, z, 0.12, h, depth, { name: 'LouverFrame' });
  box(ctx, frameMat, x0 + w - 0.12, y0, z, 0.12, h, depth, { name: 'LouverFrame' });
  const n = Math.max(3, Math.min(28, Math.round(h / 0.42)));
  for (let i = 0; i < n; i++) {
    const sy = y0 + ((i + 0.5) * h) / n;
    const blade = box(ctx, bladeMat, x0 + 0.12, sy - 0.035, z + depth * 0.2, w - 0.24, 0.07, Math.max(0.22, depth), {
      cast: false,
      bevel: false,
      name: 'LouverBladeReal',
    });
    blade.rotation.x = -0.62;
  }
}