import {
  Box,
  Camera,
  Check,
  ChevronDown,
  Wrench,
  Download,
  Palette,
  RotateCcw,
  Sparkles,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import React from 'react';
// Path tracer loads only when Render opens (phone speed).
const RenderMode = React.lazy(() =>
  import('./RenderMode').then((m) => ({ default: m.RenderMode }))
);
import {
  VENDOR_TEXTURES_CHANGED_EVENT,
  vendorDbAll,
  vendorDbDelete,
  vendorDbPut,
  type VendorTextureRecord,
} from '../lib/vendorProject';
import {
  CurtainStyle,
  ELEMENT_CATEGORY_BY_KIND,
  ElementKind,
  FacadeElement,
  FacadeSide,
  clampElementPosition,
  clampRecessDepthInches,
  clampRevealDepthInches,
  getDefaultRecessDepthInches,
  supportsRecessKind,
  isBalconyWallCutKind,
  isCompoundElementKind,
  computeDropPlacement,
  getDefaultDivisions,
  getElementDefinition,
} from '../lib/elements';
import { elementDepthFt as schemaElementDepthFt } from '../lib/elementSchema';
import {
  ElevationModel,
  computeElevationModel,
  cutIntervalOnSide,
  elementInCutZone,
  footprintPolygon,
  innerPolygonEdges,
  parapetPolygon,
  slabGoverningFloor,
  slabPolygon,
  type PlanPoint,
  ParapetStyle,
  WallFinish,
  formatFeetToFeetInches,
  formatInches,
} from '../lib/elevation';
import { DEFAULT_WALL_COLOR } from '../lib/colors';
import { elementPremiumOn, premiumClassOf, readStoredPremium } from '../lib/premiumLook';
import { arrayCopies } from '../lib/dynamicProps';
import { buildParityOverlay } from '../engine3d/designParity';
import { elBox, type DesignKit } from '../engine3d/designKit';
import { detectDeviceTier } from '../lib/deviceTier';
import {
  FloorMaterialAssignment,
  effectiveTileFt,
  getLibraryMaterial,
  getMaterialCanvas,
  getMaterialPbrCanvases,
} from '../lib/materialLibrary';
import {
  ArchCameraPreset,
  ArchThreeStudioController,
  ThreeStudioMode,
  applyArchCameraPreset,
  clearOrbitResidual,
  exportArchStudioPng,
} from '../lib/archThreeStudioModes';
import { ArchThreeStudioToolbar } from './ArchThreeStudioToolbar';
import type { ArchAoComposer } from '../lib/archAoComposer';
import {
  expandInstancedMeshes,
  meshWorldMatrices,
  optimizeRepeatedGeometry,
  type InstancingStats,
} from '../lib/archInstancing';
import {
  ARCH_SUN_SYNC_EVENT,
  ArchSunSettings,
  readStoredSunSettings,
} from '../lib/archDepthEngine';
import { realSunShadow } from '../lib/archSunCalc';
import { createArchHdriEquirectTexture } from '../lib/archHdriEnvironment';
import {
  ArchAoMode,
  readStoredAoMode,
  readStoredHdriEnabled,
  storeAoMode,
  storeHdriEnabled,
} from '../lib/archRenderPrefs';
import {
  FenestraStyle,
  createFenestraMesh,
  createFenestraPane,
  fenestraSeed,
  updateFenestraShared,
} from '../lib/archFenestra';
import {
  buildBougainvillea,
  buildNeemTree,
  buildPalmTree,
  buildShrubPlant,
  buildTropicalPlant,
  disposeArchPlantMaterials,
} from '../lib/archPlants3d';
import { ParapetColors, isParapet7, resolveParapet7, shadeHex as parapetShade } from '../lib/parapetDesigns';

/**
 * Real 3D preview — Three.js (bundled, offline-capable) with true 3D
 * geometry: projecting balconies with glass railings, recessed windows with
 * frames/sills/mullions, slab-band ledges, parapet with openings, PBR
 * procedural textures (stone / wood / plaster / brick / terracotta), ACES
 * tone mapping, soft shadows, gradient sky dome + sun, environment light,
 * fog, and a landscaped plot (paving, lawn, compound wall + gate, trees).
 * Stage 9: own procedural HDRI sky environment (sun disc on the real-sun
 * direction, clouds, horizon silhouette, ground bounce) drives glass/metal
 * reflections — subtle sky sheen, never a mirror (Zeeshan's rule), and
 * never scene.background (backdrop colours unchanged). AO engine is
 * selectable: N8AO (default) or GTAO, same 1.2 ft radius.
 *
 * The design lives in App state; this component only reads it, so toggling
 * 2D <-> 3D never loses anything.
 *
 * Units inside the scene are FEET. x: 0..plotW (left -> right), y: 0..totalH
 * (ground up), z: 0..depth (back -> front face at z = depth).
 */

const GLASS_COLOR = '#24333F'; // premium dark interior glass: flat, plain, no reflections (Zeeshan rule)
const SLAB_COLOR = '#F4EFE3'; // warm ivory slab band, not blue-white
const FRAME_COLOR = '#161D27'; // matches 2D near-black window frames (was near-white: windows read as full glass)
const MULLION_COLOR = '#232D3A';
const METAL_COLOR = '#2C3442';
const BRASS_COLOR = '#C9A227';
const WOOD_COLOR = '#6B4226';
const STONE_SILL_COLOR = '#E3DCCB';

/**
 * 2D treats #FFFFFF as "no custom colour" and substitutes a per-kind
 * default (ElementDrawing isCustomColor). Mirror that in 3D: a white/unset
 * element colour must fall back to the kind default, not render white.
 */
function customColor(el: FacadeElement, fallback: string): string {
  return el.color && el.color.toUpperCase() !== '#FFFFFF' ? el.color : fallback;
}

const IN = 1 / 12; // inches -> feet

/** Phone speed: procedural textures at 512 on small/coarse screens, 1024
 * on desktop. Cached per kind, so the cost is paid once. */
const TEXTURE_SIZE =
  typeof window !== 'undefined' &&
  (Math.min(window.innerWidth, window.innerHeight) < 700 ||
    window.matchMedia?.('(pointer: coarse)').matches)
    ? 512
    : 1024;

/** Building depth = chosen corner side width (legacy fake depth if unset). */
function buildingDepthFt(
  frontWidthFt: number,
  sideWidthsFeet?: Record<FacadeSide, number>,
  cornerSide: 'left' | 'right' = 'left'
): number {
  // Left/Right widths are one physical depth (synced in App/storage); max
  // guards legacy/embedded props so neither side clips at the rear.
  const widths = [sideWidthsFeet?.left, sideWidthsFeet?.right, sideWidthsFeet?.[cornerSide]]
    .filter((w): w is number => typeof w === 'number' && w > 0);
  return widths.length
    ? Math.max(...widths)
    : Math.min(35, Math.max(15, frontWidthFt * 0.8));
}

/** Left design x offset (ft) when legacy left width < building depth:
 *  front corner (right edge) stays anchored at the front wall. */
function leftOffsetFt(
  frontWidthFt: number,
  sideWidthsFeet?: Record<FacadeSide, number>,
  cornerSide: 'left' | 'right' = 'left'
): number {
  const D = buildingDepthFt(frontWidthFt, sideWidthsFeet, cornerSide);
  const lw = sideWidthsFeet?.left;
  return lw && lw > 0 ? Math.max(0, D - lw) : 0;
}

function sideModelFor(frontModel: ElevationModel, widthFt: number): ElevationModel {
  return computeElevationModel(
    widthFt,
    frontModel.upperFloors,
    frontModel.plinthTopInches,
    frontModel.buildingGeometry
  );
}

const SIDE_LABEL: Record<FacadeSide, string> = {
  front: 'Front',
  left: 'Left Side',
  right: 'Right Side',
  rear: 'Rear',
};

const DEFAULT_CAMERA = { azimuth: -30, elevation: 5 }; // human eye-level hero view
const CAMERA_PRESETS = {
  corner: { label: 'Corner', azimuth: -30, elevation: 5, distMul: 1.26 },
  front: { label: 'Front', azimuth: 0, elevation: 3, distMul: 1.22 },
  ortho: { label: 'Ortho', azimuth: 0, elevation: 0, distMul: 1 },
  aerial: { label: 'Aerial', azimuth: -35, elevation: 44, distMul: 1.32 },
} as const;
type CameraPresetId = keyof typeof CAMERA_PRESETS;

/**
 * Fit a true orthographic front elevation to the plot width and total
 * height (ground/plinth to parapet top), with a small margin. The camera
 * zoom is left untouched so a resize can refit the frustum without losing
 * the user's zoom level; placeCamera resets zoom when the preset is chosen.
 */
function fitFrontOrthoCamera(
  camera: THREE.OrthographicCamera,
  model: ElevationModel,
  aspect: number
): number {
  const W = model.plotWidthInches * IN;
  const H = model.totalHeightInches * IN;
  // Frame interval: headroom above the parapet (pergola / trees / motifs
  // live above totalHeight — the old symmetric margin clipped them in
  // the Render Sheet) down to below the GF plinth / ground line.
  const frameTop = H + Math.max(4.2, H * 0.12);
  const frameBottom = -3;
  const margin = Math.max(2.4, Math.min(W, H) * 0.07);
  const safeAspect = Math.max(0.2, aspect || 1);
  const halfHeight = Math.max(
    (frameTop - frameBottom) / 2 + margin * 0.4,
    (W / 2 + margin) / safeAspect
  );
  const halfWidth = halfHeight * safeAspect;
  camera.left = -halfWidth;
  camera.right = halfWidth;
  camera.top = halfHeight;
  camera.bottom = -halfHeight;
  camera.updateProjectionMatrix();
  return (frameTop + frameBottom) / 2; // frame centre Y for camera/target
}

/**
 * Exact by-value signature of every input that can change the built 3D
 * content. JSON.stringify is deliberately used instead of a hand-picked
 * field list: it covers the whole model/element/record objects (kind,
 * style, border/railing/frame styles, colour, material finish, mirror/flip,
 * depthShadow, divisions, geometry, labels and any future data field), so
 * the rebuild guard cannot silently go stale when a field is added. Key
 * order differences can only cause an unnecessary rebuild, never a missed
 * one. Returns null if the inputs cannot be serialised, in which case the
 * caller always rebuilds.
 */
function designSignature(
  model: ElevationModel,
  elements: readonly FacadeElement[],
  floorColors: Record<number, string>,
  floorFinishes: Record<number, WallFinish> | undefined,
  parapetStyle: ParapetStyle,
  sideKey = '',
  parapetColors?: ParapetColors,
  floorMaterials?: Record<number, FloorMaterialAssignment>
): string | null {
  try {
    return JSON.stringify({
      model,
      elements,
      floorColors,
      floorFinishes: floorFinishes ?? null,
      floorMaterials: floorMaterials ?? null,
      parapetStyle,
      parapetColors: parapetColors ?? null,
      sideKey,
    });
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Procedural PBR textures (generated in code — no external assets, offline)
// ---------------------------------------------------------------------------

type TextureKind =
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

/**
 * Vendor-grade material presets: finish name, real-world texture tile size
 * (feet covered by one texture repeat, so joints/grain land at true size),
 * default roughness and normal strength. Procedural PBR sets are generated
 * in code (albedo 1024 + derived normal + roughness) — no vendor photos are
 * copied; Zeeshan can upload his own vendor photo per slot (see below).
 */
const MATERIAL_PRESETS: Record<TextureKind, { label: string; scaleFt: number; roughness: number; normal: number }> = {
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

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(
  kind: TextureKind,
  size = TEXTURE_SIZE
): THREE.CanvasTexture {
  const cached = textureCache.get(kind);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d canvas unavailable');
  const rnd = mulberry(kind.length * 7919 + size);
  // Patterns are authored in a 512 design space and rendered at 1024.
  const S = 512;
  ctx.scale(size / S, size / S);

  // Near-white base so material.color tints the texture faithfully.
  ctx.fillStyle = '#EFEAE0'; // warm base: paint/stone never reads blue-white
  ctx.fillRect(0, 0, S, S);

  const speckle = (n: number, alpha: number, dark = true) => {
    for (let i = 0; i < n; i++) {
      const v = dark ? 60 + rnd() * 90 : 200 + rnd() * 55;
      ctx.fillStyle = `rgba(${v | 0},${v | 0},${(v - 4) | 0},${alpha})`;
      const r = 0.6 + rnd() * 1.8;
      ctx.beginPath();
      ctx.arc(rnd() * S, rnd() * S, r, 0, Math.PI * 2);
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
    // Ashlar courses with offset joints + per-block shade variation.
    const courseH = 42;
    const blockW = 86;
    for (let row = 0, y = 0; y < S; row++, y += courseH) {
      const offset = row % 2 === 0 ? 0 : blockW / 2;
      for (let x = -blockW; x < S + blockW; x += blockW) {
        const shade = 188 + rnd() * 58;
        ctx.fillStyle = `rgb(${shade | 0},${(shade - 2) | 0},${(shade - 8) | 0})`;
        ctx.fillRect(x + offset + 1.5, y + 1.5, blockW - 3, courseH - 3);
        // faint inner top highlight for depth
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
    // Horizontal planks with grain strokes.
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
        for (let x = 0; x <= S; x += 32) {
          ctx.lineTo(x, gy + (rnd() - 0.5) * 3);
        }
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
    // Large concrete pavers.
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
      ctx.strokeStyle = `rgba(${50 + rnd() * 30 | 0},${g | 0},${40 + rnd() * 30 | 0},0.5)`;
      ctx.lineWidth = 1;
      const x = rnd() * S;
      const y = rnd() * S;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rnd() - 0.5) * 3, y - 2 - rnd() * 3);
      ctx.stroke();
    }
  } else if (kind === 'jaali') {
    // Perforated screen: dark diamond cutouts on a light field.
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
    // Roller-shutter curtain: tight horizontal slats with a highlight lip
    // and shadow groove per slat (matches the 2D slat lines).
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
    // Horizontal slat / louver panel.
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
    // Random rubble: irregular polygonal stones, varied tone, dark mortar.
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
    // Dry-stack ledgestone: thin tight courses, staggered lengths.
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
    // Chain-link / welded diamond wire mesh over a dark cavity.
    ctx.fillStyle = '#3A4149';
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(205,213,222,0.95)';
    ctx.lineWidth = 2.2;
    const cell = 26;
    for (let i = -S; i < S * 2; i += cell) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + S, S); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i + S, 0); ctx.lineTo(i, S); ctx.stroke();
    }
  } else if (kind === 'perforated') {
    // Perforated sheet: staggered round holes on a light field.
    ctx.fillStyle = '#E9EBEC';
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(48,54,62,0.9)';
    const cell = 24;
    for (let row = 0, y = cell / 2; y < S; row++, y += cell) {
      for (let x = (row % 2 ? cell : cell / 2); x < S; x += cell) {
        ctx.beginPath();
        ctx.arc(x, y, 5.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    speckle(200, 0.03);
  } else if (kind === 'corrugated') {
    // Vertical corrugated ribs: alternating highlight / trough.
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
    // Leaf jaali: dark leaf silhouettes on a light field.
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
        ctx.beginPath(); ctx.moveTo(cx, cy - 13); ctx.lineTo(cx, cy + 13); ctx.stroke();
      }
    }
  } else if (kind === 'panelgrid') {
    // Large modular cassettes / slabs with dark express joints.
    const cellW = 128;
    const cellH = 86;
    for (let y = 0; y < S; y += cellH) {
      for (let x = 0; x < S; x += cellW) {
        const shade = 228 + rnd() * 20;
        ctx.fillStyle = `rgb(${shade | 0},${shade | 0},${(shade - 4) | 0})`;
        ctx.fillRect(x + 2.5, y + 2.5, cellW - 5, cellH - 5);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(x + 2.5, y + 2.5, cellW - 5, 3);
      }
    }
    speckle(250, 0.03);
  } else if (kind === 'cementboard') {
    // Fibre-cement board: matte stipple only. Panel seams are geometry
    // matched to the 2D count (texture joints/rivets read as extra lines).
    ctx.fillStyle = '#ECECE8';
    ctx.fillRect(0, 0, S, S);
    speckle(1600, 0.06);
  } else if (kind === 'vwood') {
    // Vertical timber planks with grain + butt joints.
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
    // PV cells: dark blue field, cell grid + busbars (tinted by material).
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
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, S); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(S, i); ctx.stroke();
    }
  } else if (kind === 'motif') {
    // One decorative-parapet cell: framed square + diamond (2D frieze).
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
    // ACP: brushed-metal streaks, 4ft cassette joints, fixing rivets.
    for (let i = 0; i < 900; i++) {
      const y = rnd() * S;
      ctx.strokeStyle = `rgba(${150 + rnd() * 80 | 0},${155 + rnd() * 80 | 0},${160 + rnd() * 80 | 0},0.16)`;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y + (rnd() - 0.5) * 2); ctx.stroke();
    }
  } else if (kind === 'laminate' || kind === 'teak') {
    // Continuous veneer / teak leaf: long grain, cathedral arcs, no joints.
    const vertical = kind === 'teak';
    for (let i = 0; i < 130; i++) {
      const p0 = rnd() * S;
      const dark = rnd() > 0.35;
      ctx.strokeStyle = dark ? `rgba(74,48,26,${0.18 + rnd() * 0.3})` : `rgba(255,244,220,${0.12 + rnd() * 0.18})`;
      ctx.lineWidth = 0.8 + rnd() * 2.2;
      ctx.beginPath();
      if (vertical) { ctx.moveTo(p0, 0); for (let y = 0; y <= S; y += 32) ctx.lineTo(p0 + Math.sin(y / 90 + i) * 4, y); }
      else { ctx.moveTo(0, p0); for (let x = 0; x <= S; x += 32) ctx.lineTo(x, p0 + Math.sin(x / 90 + i) * 4); }
      ctx.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const cx = rnd() * S, cy = rnd() * S;
      ctx.strokeStyle = 'rgba(74,48,26,0.28)'; ctx.lineWidth = 1.2;
      for (let r = 6; r < 42; r += 7) { ctx.beginPath(); ctx.ellipse(cx, cy, vertical ? r * 0.45 : r, vertical ? r : r * 0.45, 0, 0, Math.PI * 2); ctx.stroke(); }
    }
    speckle(300, 0.04);
  } else if (kind === 'kota') {
    // Kota: 2ft cleft slabs, blue-grey mottling, natural pitting, joints.
    const cell = 128;
    for (let y = 0; y < S; y += cell) for (let x = 0; x < S; x += cell) {
      const shade = 205 + rnd() * 34;
      ctx.fillStyle = `rgb(${(shade - 14) | 0},${(shade - 4) | 0},${shade | 0})`;
      ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = `rgba(90,110,120,${0.05 + rnd() * 0.1})`;
        ctx.beginPath(); ctx.ellipse(x + rnd() * cell, y + rnd() * cell, 6 + rnd() * 22, 3 + rnd() * 9, rnd() * 3, 0, Math.PI * 2); ctx.fill();
      }
    }
    speckle(1600, 0.07);
  } else if (kind === 'concrete') {
    // Fair-face concrete: formwork board lines, tie holes, mottling, streaks.
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgba(120,124,128,${0.04 + rnd() * 0.07})`;
      ctx.beginPath(); ctx.ellipse(rnd() * S, rnd() * S, 30 + rnd() * 90, 14 + rnd() * 40, rnd() * 3, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 24; i++) {
      const x = rnd() * S;
      ctx.strokeStyle = `rgba(100,104,108,${0.08 + rnd() * 0.1})`; ctx.lineWidth = 2 + rnd() * 5;
      ctx.beginPath(); ctx.moveTo(x, rnd() * S * 0.4); ctx.lineTo(x + (rnd() - 0.5) * 6, S); ctx.stroke();
    }
    speckle(2200, 0.06);
  } else if (kind === 'granite') {
    // Granite: dense mineral speckle, no veining.
    ctx.fillStyle = '#E4E4E2';
    ctx.fillRect(0, 0, S, S);
    speckle(5200, 0.16);
    speckle(2600, 0.1, false);
  }

  // Fine micro-grain at full 1024 resolution (vendor-photo crispness).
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
  tex.anisotropy = 16;
  textureCache.set(kind, tex);
  return tex;
}

/** Clone a texture with a repeat so each surface tiles at true scale. */
function tiledTex(base: THREE.Texture, rx: number, ry: number): THREE.CanvasTexture {
  const t = base.clone() as THREE.CanvasTexture;
  t.repeat.set(Math.max(0.15, rx), Math.max(0.15, ry));
  t.anisotropy = 16;
  t.needsUpdate = true;
  return t;
}
function tiled(kind: TextureKind, rx: number, ry: number): THREE.CanvasTexture {
  return tiledTex(canvasTexture(kind), rx, ry);
}
/** Repeat counts for a surface of wFt x hFt at the preset's true scale. */
function repeatFor(kind: TextureKind, wFt: number, hFt: number): [number, number] {
  const scale = MATERIAL_PRESETS[kind].scaleFt;
  return [Math.max(0.15, wFt / scale), Math.max(0.15, hFt / scale)];
}

// Derived PBR maps from the albedo canvas: Sobel normal + roughness variation.
const normalCache = new Map<string, THREE.CanvasTexture>();
const roughnessCache = new Map<string, THREE.CanvasTexture>();
function derivedMaps(kind: TextureKind): { normal: THREE.CanvasTexture; roughness: THREE.CanvasTexture } {
  const hitN = normalCache.get(kind);
  const hitR = roughnessCache.get(kind);
  if (hitN && hitR) return { normal: hitN, roughness: hitR };
  const src = canvasTexture(kind).image as HTMLCanvasElement;
  const N = 512;
  const work = document.createElement('canvas');
  work.width = N; work.height = N;
  const wctx = work.getContext('2d');
  if (!wctx) throw new Error('2d canvas unavailable');
  wctx.drawImage(src, 0, 0, N, N);
  const px = wctx.getImageData(0, 0, N, N).data;
  const height = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) {
    height[i] = (px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114) / 255;
  }
  const nCanvas = document.createElement('canvas'); nCanvas.width = N; nCanvas.height = N;
  const rCanvas = document.createElement('canvas'); rCanvas.width = N; rCanvas.height = N;
  const nctx = nCanvas.getContext('2d'); const rctx = rCanvas.getContext('2d');
  if (!nctx || !rctx) throw new Error('2d canvas unavailable');
  const nImg = nctx.createImageData(N, N);
  const rImg = rctx.createImageData(N, N);
  const strength = 3.1;
  const at = (x: number, y: number) => height[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
    const i = (y * N + x) * 4;
    nImg.data[i] = ((-dx * inv) * 0.5 + 0.5) * 255;
    nImg.data[i + 1] = ((dy * inv) * 0.5 + 0.5) * 255;
    nImg.data[i + 2] = (inv * 0.5 + 0.5) * 255;
    nImg.data[i + 3] = 255;
    // Darker albedo (joints/grain) reads rougher; polished fields smoother.
    const rough = Math.max(120, Math.min(255, 252 - (1 - height[y * N + x]) * 185));
    rImg.data[i] = rough; rImg.data[i + 1] = rough; rImg.data[i + 2] = rough; rImg.data[i + 3] = 255;
  }
  nctx.putImageData(nImg, 0, 0);
  rctx.putImageData(rImg, 0, 0);
  const mk = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16;
    return t;
  };
  const normal = mk(nCanvas); const roughness = mk(rCanvas);
  normalCache.set(kind, normal); roughnessCache.set(kind, roughness);
  return { normal, roughness };
}

// ---------------------------------------------------------------------------
// User vendor-photo textures: Zeeshan uploads his OWN vendor photo per
// material slot; it replaces the procedural albedo for those kinds in the
// realistic Corner view and in GLB export. Stored only on this device
// (IndexedDB), never uploaded anywhere. Exact Colour ortho stays flat hex.
// ---------------------------------------------------------------------------
interface VendorTexture {
  texture: THREE.CanvasTexture;
  tileFt: number;
  rotationDeg: number;
  roughness: number;
  version: number;
  name: string;
}
const vendorTextures = new Map<TextureKind, VendorTexture>();
let vendorVersionCounter = 0;
const VENDOR_SLOTS: { id: string; label: string; kinds: TextureKind[] }[] = [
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
type VendorRecord = VendorTextureRecord;
function vendorTextureFromDataUrl(rec: VendorRecord): Promise<VendorTexture> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const max = 1024;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(2, Math.round(img.width * scale));
      canvas.height = Math.max(2, Math.round(img.height * scale));
      const c2 = canvas.getContext('2d');
      if (!c2) { reject(new Error('canvas unavailable')); return; }
      c2.drawImage(img, 0, 0, canvas.width, canvas.height);
      const texture = new THREE.CanvasTexture(canvas);
      texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.RepeatWrapping;
      texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 16;
      resolve({ texture, tileFt: rec.tileFt, rotationDeg: rec.rotationDeg, roughness: rec.roughness, version: ++vendorVersionCounter, name: rec.name });
    };
    img.onerror = () => reject(new Error('image load failed'));
    img.src = rec.dataUrl;
  });
}
function applyVendorRecord(rec: VendorRecord, vt: VendorTexture): void {
  const slot = VENDOR_SLOTS.find((v) => v.id === rec.slot);
  if (!slot) return;
  for (const kind of slot.kinds) vendorTextures.set(kind, vt);
}
function vendorMaterial(ctx: BuildCtx, kind: TextureKind, wFt: number, hFt: number, exactHex?: string): THREE.MeshStandardMaterial | null {
  const vendor = vendorTextures.get(kind);
  if (!vendor) return null;
  return mat(ctx, `vendor|${kind}|${vendor.version}|${exactHex ?? ''}|${Math.round(wFt * 2)}x${Math.round(hFt * 2)}`, () => {
    const rx = Math.max(0.15, wFt / Math.max(0.5, vendor.tileFt));
    const ry = Math.max(0.15, hFt / Math.max(0.5, vendor.tileFt));
    const map = tiledTex(vendor.texture, rx, ry);
    map.center.set(0.5, 0.5);
    map.rotation = THREE.MathUtils.degToRad(vendor.rotationDeg);
    const bump = tiledTex(vendor.texture, rx, ry);
    bump.center.set(0.5, 0.5);
    bump.rotation = map.rotation;
    const vendorMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF', // vendor photo as-is, no tint
      map, bumpMap: bump, bumpScale: 0.22,
      roughness: vendor.roughness,
      metalness: kind === 'acp' || kind === 'panelgrid' ? 0.3 : 0,
      envMapIntensity: kind === 'acp' || kind === 'panelgrid' ? 0.9 : 0.45,
    });
    // Exact Colour ortho shows the element's 2D hex, not the photo.
    if (exactHex) vendorMat.userData.__exactHex = exactHex;
    return vendorMat;
  }) as THREE.MeshStandardMaterial;
}

function shadeHex(hex: string, factor: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return hex;
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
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
    case 'cement':
      return 'plaster';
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

// ---------------------------------------------------------------------------
// Scene construction (units: feet)
// ---------------------------------------------------------------------------

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitBoxEdges = new THREE.EdgesGeometry(unitBox);
const unitCyl12 = new THREE.CylinderGeometry(1, 1, 1, 12);
const unitCyl20 = new THREE.CylinderGeometry(1, 1, 1, 20);
const unitSphere = new THREE.IcosahedronGeometry(1, 1);
const SHARED_UNIT_GEOS = new Set<THREE.BufferGeometry>([
  unitBox,
  unitCyl12,
  unitCyl20,
  unitSphere,
]);

interface OpeningRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface BuildCtx {
  group: THREE.Group;
  /** Named subgroup the current element/section builds into (Twinmotion
   *  selectability: every design element stays its own node). Unset for
   *  top-level content. */
  currentGroup?: THREE.Group;
  /** Per-build material cache keyed by spec string. */
  mats: Map<string, THREE.Material>;
  /** Building depth in feet (back z=0 -> front face z=depth). */
  depth: number;
  /** Front face z per element id, precomputed from 2D draw order. */
  faceZ: Map<string, number>;
  /** Element ids with a REAL cut opening in the wall skin (Stage 6):
   *  rect windows/doors/jaali cut through cladding AND wall analytically;
   *  arched/round get Shape-with-holes spandrels. No CSG library needed. */
  openingIds?: Set<string>;
  model: ElevationModel;
  /** Front model carrying per-floor signed edges (side/rear setbacks v17.11). */
  frontModel?: ElevationModel;
  /** Elevation this context builds (front / left / right). */
  side?: FacadeSide;
  /** Side joined to Front at the visible corner (front return direction). */
  cornerSide?: 'left' | 'right';
  elements?: readonly FacadeElement[];
  /** All sides' elements (corner-composite dedupe checks). */
  allElements?: readonly FacadeElement[];
  floorColors: Record<number, string>;
  floorFinishes?: Record<number, WallFinish>;
  /** Stage 8 Material Library assignment per floor wall zone. */
  floorMaterials?: Record<number, FloorMaterialAssignment>;
  /** Stage 10 fenestra interior-mapping panes (QA A/B: localStorage
   *  'facade-fenestra' = 'off' restores glass + curtain boxes). */
  fenestra?: boolean;
  /** Stage 10 parametric plants (QA A/B: 'facade-plants' = 'off'). */
  plants?: boolean;
}

function mat(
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

/** Wall material for a floor: procedural texture tinted with the floor colour. */
// Stage 8: shared base textures per library material (never disposed with
// a rebuild — clones carry per-surface repeat/rotation). The albedo canvas
// is the exact canvas the 2D SVG pattern encodes.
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
    t.anisotropy = 16;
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

let sharedPlasterMicro: { bump: THREE.CanvasTexture; rough: THREE.CanvasTexture } | null = null;
function getSharedPlasterMicro() {
  if (!sharedPlasterMicro) sharedPlasterMicro = { bump: tiled('plaster', 3, 3), rough: tiledTex(derivedMaps('plaster').roughness, 3, 3) };
  return sharedPlasterMicro;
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
  const ox = ((offsetXFt / tile.widthFt) % 1 + 1) % 1;
  const oy = ((offsetYFt / tile.heightFt) % 1 + 1) % 1;
  const key =
    `libmat|${libMat.id}|${assignment.scale}|${assignment.rotationDeg}|` +
    `${assignment.tintHex ?? ''}|${rx.toFixed(2)}x${ry.toFixed(2)}@${ox.toFixed(2)},${oy.toFixed(2)}`;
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
    // Exact Colour ortho shows the material's representative hex.
    m.userData.__exactHex = assignment.tintHex ?? libMat.baseHex;
    m.userData.__libraryMaterialId = libMat.id;
    return m;
  }) as THREE.MeshStandardMaterial;
}

function wallMat(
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
  const ox = ((offsetXFt / scale) % 1 + 1) % 1;
  const oy = ((offsetYFt / scale) % 1 + 1) % 1;
  const key = `wall|${kind}|${color}|${finishRoughness(finish)}|${rx.toFixed(2)}x${ry.toFixed(2)}@${ox.toFixed(2)},${oy.toFixed(2)}`;
  const derived = derivedMaps(kind);
  return mat(ctx, key, () => {
    const mapTex = tiled(kind, rx, ry); const normTex = tiledTex(derived.normal, rx, ry); const roughTex = tiledTex(derived.roughness, rx, ry);
    mapTex.offset.set(ox, oy); normTex.offset.set(ox, oy); roughTex.offset.set(ox, oy);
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

function flatMat(
  ctx: BuildCtx,
  color: string,
  roughness = 0.85,
  metalness = 0
): THREE.MeshStandardMaterial {
  return mat(ctx, `flat|${color}|${roughness}|${metalness}`, () => {
    // Micro plaster grain only on matte masonry/plaster — never smooth
    // trims, sills or frames (speckled-trim fix).
    const usePlasterMicro = roughness >= 0.78 && metalness <= 0.15;
    const micro = usePlasterMicro ? getSharedPlasterMicro() : null;
    // Only assign maps when defined: passing bumpMap/roughnessMap as
    // undefined makes three r187 warn per material (dozens in console).
    return new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      ...(micro ? { bumpMap: micro.bump, bumpScale: 0.14, roughnessMap: micro.rough } : {}),
      envMapIntensity: metalness > 0.35 ? 1.15 : roughness < 0.55 ? 0.65 : 0.38,
    });
  }) as THREE.MeshStandardMaterial;
}

function glassMat(ctx: BuildCtx): THREE.MeshStandardMaterial {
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
        envMapIntensity: 1.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
  ) as THREE.MeshStandardMaterial;
  m.userData.__exactHex = '#B9CFE2'; // 2D pane fill — Exact Ortho unchanged
  m.userData.__exactOpacity = 1;
  return m;
}

function railingGlassMat(ctx: BuildCtx): THREE.MeshStandardMaterial {
  // Balcony/railing glass: paler + clearer than window glass so the two
  // layers never merge into one full-glass wall (Zeeshan, 2026-12-10).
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
        envMapIntensity: 1.25,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
  ) as THREE.MeshStandardMaterial;
  m.userData.__exactHex = '#DDEBF4';
  m.userData.__exactOpacity = 0.55;
  return m;
}

function texturedMat(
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

/**
 * Add a box. (x, y, z) is the minimum corner; w/h/d in feet.
 * Returns the mesh.
 */

/**
 * Zeeshan rule (v14.16): 3D must not invent lines the 2D drawing does not
 * have. These "vendor detail" micro-strips (fake joints, bevels, drip
 * grooves, control joints, flashing, screws, beads, drainage slots…) read
 * as unnecessary lines in Front Ortho, so they are never built. Real
 * geometry (frames, mullions, rails, handles, panel joints matched to the
 * 2D counts in buildCladding) is unaffected.
 */
const EXTRA_LINE_NAMES = new Set([
  'PanelJoint','PanelJointV','PanelJointH','PanelBevelTop','PanelBevelBottom',
  'PanelBevelSide','TopFlashing','StarterTrack','PanelFixingScrew','CarrierChannel',
  'SlabDripGroove','SlabControlJoint','SlabSideDripGroove','SlabSideControlJoint',
  'SlabTopBevel','SlabEdgeTrim','PlinthDripGroove','PlinthSideDripGroove',
  'CopingDripGroove','CopingJoint','CopingBevel','CopingSideDripGroove',
  'CopingSideJoint','CopingGroove','WallControlJoint','CapitalDripGroove',
  'CorniceDripGroove','DentilDripGroove','CoveDripGroove','DripGroove',
  'ControlJoint','BandBevel','SillDripGroove','BaySillDrip','BayFlashing',
  'StoneBevel','DrainageSlot','GlazingBead','SiliconeJoint','GlassSiliconeJoint',
  'PlanterTileJoint','PillarStoneJoint','PillarCapDrip','FinJoint',
  'CorbelRowShadowGroove','ShadowGroove','RevealLine','BalconyFloorTiles',
  'LawnStripe','SideLawnStripe','AnchorBolt','WeldCollar','DownpipeClamp',
  'PipeStrap','StripEdge','SoffitRib','GrooveJoint','BrickMortarCourse',
  'SashStile','SashRail','SashBottomRail','TopTrack','BottomTrack','SashRoller',
  'CasementHinge','Hinge','SillEndCap','GlassClamp','BasePlate','PanelMoulding',
]);

function box(
  ctx: BuildCtx,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  opts?: { cast?: boolean; receive?: boolean; parent?: THREE.Group; name?: string }
): THREE.Mesh {
  const m = new THREE.Mesh(unitBox, material);
  m.position.set(x + w / 2, y + h / 2, z + d / 2);
  m.scale.set(Math.max(0.01, w), Math.max(0.01, h), Math.max(0.01, d));
  m.castShadow = opts?.cast ?? true;
  m.receiveShadow = opts?.receive ?? true;
  if (opts?.name) m.name = opts.name;
  if (opts?.parent) { if (!m.name || !EXTRA_LINE_NAMES.has(m.name)) opts.parent.add(m); }
  else addObj(ctx, m);
  return m;
}


/** v17.94 extruded plan polygon (inches) as horizontal slab/plinth/
 *  terrace between y and y+h feet. Cut void contains no geometry. */
function polySlab3d(ctx: BuildCtx, material: THREE.Material, poly: readonly PlanPoint[], y: number, h: number, name: string): void {
  if (poly.length < 3 || h <= 0.01) return;
  const shape = new THREE.Shape();
  poly.forEach((q, i) => (i === 0 ? shape.moveTo(q.x * IN, q.z * IN) : shape.lineTo(q.x * IN, q.z * IN)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
  geo.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(geo, material);
  m.name = name; m.position.y = y + h; m.castShadow = true; m.receiveShadow = true;
  addObj(ctx, m);
}
/** Wall/parapet/fascia box along a plan edge (feet). */
function edgeBox3d(ctx: BuildCtx, material: THREE.Material, ax: number, az: number, bx: number, bz: number,
  y: number, h: number, th: number, name: string, toward?: { x: number; z: number }): void {
  const len = Math.hypot(bx - ax, bz - az);
  if (len < 0.05 || h <= 0.01) return;
  let mx = (ax + bx) / 2, mz = (az + bz) / 2;
  if (toward) {
    const nx = -(bz - az) / len, nz = (bx - ax) / len;
    const sgn = (toward.x - mx) * nx + (toward.z - mz) * nz >= 0 ? 1 : -1;
    mx += nx * sgn * th / 2; mz += nz * sgn * th / 2;
  }
  const m = new THREE.Mesh(unitBox, material);
  m.name = name; m.scale.set(len, h, th); m.position.set(mx, y + h / 2, mz);
  m.rotation.y = -Math.atan2(bz - az, bx - ax);
  m.castShadow = true; m.receiveShadow = true;
  addObj(ctx, m);
}
function cylinder(
  ctx: BuildCtx,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  rTop: number,
  rBottom: number,
  h: number,
  radial = 20,
  opts?: { rotX?: number; rotZ?: number; cast?: boolean; receive?: boolean; name?: string }
): THREE.Mesh {
  const isUniform = Math.abs(rTop - rBottom) < 1e-4;
  let m: THREE.Mesh;
  if (isUniform) {
    // Shared unit cylinder (radius 1, height 1, centred) scaled to size, so
    // optimizeRepeatedGeometry batches pipes/posts/balusters of any size.
    // Position semantics unchanged: y is base (centre when rotZ).
    m = new THREE.Mesh(radial <= 14 ? unitCyl12 : unitCyl20, material);
    m.scale.set(Math.max(0.005, rTop), Math.max(0.01, h), Math.max(0.005, rTop));
  } else {
    m = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBottom, h, Math.min(radial, 16)),
      material
    );
  }
  m.position.set(x, opts?.rotZ ? y : y + h / 2, z);
  if (opts?.rotX) m.rotation.x = opts.rotX;
  if (opts?.rotZ) m.rotation.z = opts.rotZ;
  m.castShadow = opts?.cast ?? true;
  m.receiveShadow = opts?.receive ?? true;
  if (opts?.name) m.name = opts.name;
  addObj(ctx, m);
  return m;
}

function sphere(
  ctx: BuildCtx,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  r: number,
  name?: string
): THREE.Mesh {
  const m = new THREE.Mesh(unitSphere, material);
  m.position.set(x, y, z);
  m.scale.setScalar(Math.max(0.01, r));
  m.castShadow = true;
  m.receiveShadow = true;
  if (name) m.name = name;
  addObj(ctx, m);
  return m;
}

/** Diagonal / sloped bar between two points in the facade plane (X-bracing,
 *  Z-braces, stair stringers, sail cables, swing chains). */
function barBetween(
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
    name,
  });
  m.position.set((x1 + x2) / 2, (y1 + y2) / 2, z + depth / 2);
  m.rotation.z = Math.atan2(y2 - y1, x2 - x1);
  return m;
}

/** True 3D bar between two points (corbels/brackets bracing back to the wall,
 *  X-legs). barBetween alone is facade-plane only, so Z-braces used to render
 *  as vertical posts floating at the front face. */
function barBetween3D(
  ctx: BuildCtx,
  material: THREE.Material,
  x1: number, y1: number, z1: number,
  x2: number, y2: number, z2: number,
  thick = 0.09,
  name?: string
): THREE.Mesh {
  const a = new THREE.Vector3(x1, y1, z1);
  const b = new THREE.Vector3(x2, y2, z2);
  const len = a.distanceTo(b);
  const m = box(ctx, material, 0, 0, 0, len, thick, thick, { cast: false, name });
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(
    new THREE.Vector3(1, 0, 0),
    b.sub(a).normalize()
  );
  return m;
}

/** Flat extruded shape in the facade plane (arches, gables, sails, motifs).
 *  Shape coordinates are local feet; placed at (x, y, z), extruded +z. */
function extrudeShape(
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

/** Rectangle with a semicircular arch top, local coords from (0,0). */
function archShape(w: number, h: number): THREE.Shape {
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

/** Arch outline ring (outer arch with inner arch hole) for frames. */
function archRingShape(w: number, h: number, t: number): THREE.Shape {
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

/** Rectangle-minus-arch spandrel: fills the corners of the rectangular
 *  wall opening around an arched window/door with wall material, so the
 *  arch head is a true shaped hole (own extrude, no CSG). Local coords. */
function archSpandrelShape(w: number, h: number): THREE.Shape {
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

/** Rectangle-minus-circle spandrel for round windows. Local coords. */
function roundSpandrelShape(w: number, h: number): THREE.Shape {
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

/** Small emissive lamp-glow material (shared). */
function glowMat(ctx: BuildCtx): THREE.Material {
  return mat(
    ctx,
    'lamp-glow',
    () =>
      new THREE.MeshStandardMaterial({
        color: '#FFC766',
        emissive: '#FFB347',
        emissiveIntensity: 1.6,
        roughness: 0.4,
      })
  );
}

/** Greenery cluster. Stage 10: parametric shrub — instanced leaf cards
 *  on an ellipsoid shell over a dark core (archPlants3d). */
function shrub(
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
  // Layered foliage cluster (dark core, mid + sunlit tips) — reads as a
  // planted shrub, not a green ball.
  const mats = ['#2F5D2E', '#3E7C3A', '#558F43', '#6FA855'].map((c) => flatMat(ctx, c, 0.98));
  const rnd = mulberry(Math.round((x * 31 + z * 57 + r * 101) * 10));
  const core = sphere(ctx, mats[0], x, y, z, r, 'Shrub');
  core.scale.set(1.15, 0.82, 1.05);
  for (let i = 0; i < 9; i++) {
    const a = rnd() * Math.PI * 2;
    const d = r * (0.45 + rnd() * 0.55);
    const s = sphere(ctx, mats[1 + (i % 3)], x + Math.cos(a) * d, y + (rnd() - 0.25) * r * 0.7, z + Math.sin(a) * d * 0.8, r * (0.34 + rnd() * 0.26), 'ShrubLeafCluster');
    s.scale.set(1.15, 0.78, 1);
    s.rotation.y = a;
  }
}

/**
 * Front face z for an element: the wall face, or the front of any cladding /
 * structural surface placed earlier in 2D draw order that overlaps it — so a
 * window drawn over a wood panel sits ON the panel instead of behind it.
 */
function faceZFor(ctx: BuildCtx, el: FacadeElement): number {
  return ctx.faceZ.get(el.id) ?? ctx.depth;
}

/** True when this element has a real hole cut in the wall skin. */
function isHoled(ctx: BuildCtx, el: FacadeElement): boolean {
  return ctx.openingIds ? ctx.openingIds.has(el.id) : faceZFor(ctx, el) === ctx.depth;
}

const SKIN_FT = 0.78; // wall skin thickness (buildMass / buildSideSkin)

/** Wall-material spandrel filling a rect opening around an arch/circle,
 *  spanning the skin (and any cladding panel in front of it). */
function buildSpandrel(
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
  const mat = wallMat(
    ctx,
    floorColorAt(ctx, y0 + h / 2),
    floorFinishAt(ctx, y0 + h / 2),
    w,
    h
  );
  const zBack = D - SKIN_FT;
  extrudeShape(ctx, mat, shape, x0, y0, zBack, Math.max(0.1, F - zBack), name);
}

function floorColorAt(ctx: BuildCtx, yFt: number): string {
  const { model, floorColors } = ctx;
  for (let i = model.floors.length - 1; i >= 0; i--) {
    if (yFt * 12 >= model.floors[i].floorLevelInches) {
      return floorColors[i] ?? DEFAULT_WALL_COLOR;
    }
  }
  return floorColors[0] ?? DEFAULT_WALL_COLOR;
}

function floorFinishAt(
  ctx: BuildCtx,
  yFt: number
): WallFinish | undefined {
  const { model, floorFinishes } = ctx;
  if (!floorFinishes) return undefined;
  for (let i = model.floors.length - 1; i >= 0; i--) {
    if (yFt * 12 >= model.floors[i].floorLevelInches) {
      return floorFinishes[i];
    }
  }
  return floorFinishes[0];
}

function floorMaterialAt(
  ctx: BuildCtx,
  yFt: number
): FloorMaterialAssignment | undefined {
  const { model, floorMaterials } = ctx;
  if (!floorMaterials) return undefined;
  for (let i = model.floors.length - 1; i >= 0; i--) {
    if (yFt * 12 >= model.floors[i].floorLevelInches) {
      return floorMaterials[i];
    }
  }
  return floorMaterials[0];
}

// --- Naming (GLB / Twinmotion: every element stays a separate, named node) ---



/** Add an object to the current named subgroup, or the top-level group. */
function addObj(ctx: BuildCtx, obj: THREE.Object3D): THREE.Object3D {
  if (obj.name && EXTRA_LINE_NAMES.has(obj.name)) return obj; // extra 3D-only line: skip
  (ctx.currentGroup ?? ctx.group).add(obj);
  return obj;
}

/**
 * Build `fn` inside a named subgroup of the current group. Restores the
 * previous subgroup afterwards, so sibling elements never merge into one
 * blob in the exported GLB.
 */
function withGroup<T>(ctx: BuildCtx, name: string, fn: () => T): T {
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

// --- Stage 10: fenestra panes + parametric plants ---------------------------

function fenestraOn(ctx: BuildCtx): boolean {
  return ctx.fenestra !== false;
}
function plantsOn(ctx: BuildCtx): boolean {
  return ctx.plants !== false;
}

/** One interior-mapping pane (room/curtains/blinds behind glass, one draw).
 *  (x, y) is the pane's bottom-left in feet, z its plane. */
function addFenestra(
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

/** True when a curtain-interior element overlays this glazing — that
 *  element then owns the fenestra pane (its style/colour), so the window
 *  builder must not add a second one. */
function hasCurtainOverlay(ctx: BuildCtx, el: FacadeElement): boolean {
  return (ctx.elements ?? []).some((o) => {
    if (o.kind !== 'curtain-interior') return false;
    const ox = Math.min(el.xInches + el.widthInches, o.xInches + o.widthInches) - Math.max(el.xInches, o.xInches);
    const oy = Math.min(el.yInches + el.heightInches, o.yInches + o.heightInches) - Math.max(el.yInches, o.yInches);
    return ox > el.widthInches * 0.4 && oy > el.heightInches * 0.4;
  });
}

/** Place a parametric plant group at (x, y, z) in the current group. */
function addPlant(ctx: BuildCtx, plant: THREE.Group, x: number, y: number, z: number): void {
  plant.position.set(x, y, z);
  addObj(ctx, plant);
}

const FLOOR_LABELS = ['GF', 'FF', 'SF', 'TF', '4F', '5F', '6F'] as const;

/** Floor label (GF / FF / SF …) for a height in feet above ground level. */
function floorLabelFor(ctx: BuildCtx, yFt: number): string {
  const { model } = ctx;
  let idx = 0;
  for (let i = 0; i < model.floors.length; i++) {
    if (yFt * 12 >= model.floors[i].floorLevelInches) idx = i;
  }
  return FLOOR_LABELS[idx] ?? `F${idx}`;
}

/**
 * Node name for one design element, e.g. `Window_FF_02_two-track-sliding`
 * or `Balcony_GF_01_glass-railing-balcony`. Stable per element id + kind,
 * so Twinmotion can select, hide or move each element on its own.
 */
function elementGroupName(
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

// --- Building mass ---------------------------------------------------------

function buildMass(ctx: BuildCtx, openings: OpeningRect[]): void {
  const { model, depth: D } = ctx;
  const W = model.plotWidthInches * IN;
  const plinthH = model.plinthTopInches * IN;
  const SKIN = 0.78; // front skin thickness — deep window/door recess, real shadow reveal

  for (const floor of model.floors) {
    const floorLabel = FLOOR_LABELS[floor.index] ?? `F${floor.index}`;
    withGroup(ctx, `Floor_${floorLabel}_Mass`, () => {
    const y0 = floor.floorLevelInches * IN;
    const clearH = floor.clearHeightInches * IN;
    const slabH = floor.slabThicknessInches * IN;
    const color = ctx.floorColors[floor.index] ?? DEFAULT_WALL_COLOR;
    const finish = ctx.floorFinishes?.[floor.index];
    const wall = wallMat(ctx, color, finish, W, clearH, ctx.floorMaterials?.[floor.index]);
    // Stage 6 hollow interior: NO solid core. The front/side/rear skins,
    // slab bands, plinth and terrace floor enclose a real room volume, so
    // every cut opening (window, door, jaali, vent) is genuinely
    // see-through to the interior — and through an aligned rear/side
    // opening, straight out of the building. (Before: a solid dark core
    // box terminated every opening 0.78 ft behind the facade.)
    // Front skin built from segments around the window/door openings, so
    // openings are REAL holes with visible jambs — not dark plates.
    const yBot = y0;
    const yTop = y0 + clearH;
    // Per-floor envelope (same schema as 2D): wall may set in or cantilever
    // beyond plot, front plane may recess. 3D previously ignored setbacks.
    const fx0 = floor.leftInches * IN;
    const fx1 = floor.rightInches * IN;
    const zFront = D - floor.frontSetbackInches * IN;
    const rects = openings
      .map((r) => ({
        x0: Math.max(fx0, r.x0 - 0.1),
        y0: Math.max(yBot, r.y0 - 0.1),
        x1: Math.min(fx1, r.x1 + 0.1),
        y1: Math.min(yTop, r.y1 + 0.1),
      }))
      .filter((r) => r.x1 > r.x0 && r.y1 > r.y0 && r.y0 < yTop && r.y1 > yBot);
    const ys = [
      ...new Set([yBot, yTop, ...rects.flatMap((r) => [r.y0, r.y1])]),
    ].sort((a, b) => a - b);
    for (let i = 0; i < ys.length - 1; i++) {
      const ya = ys[i];
      const yb = ys[i + 1];
      if (yb - ya < 0.01) continue;
      const covered = rects
        .filter((r) => r.y0 <= ya + 0.01 && r.y1 >= yb - 0.01)
        .map((r) => [r.x0, r.x1] as const)
        .sort((a, b) => a[0] - b[0]);
      let cx = fx0;
      const fill = (x0: number, x1: number) => {
        // v17.93 corner/slant: front skin stops at the notch/slant cut so
        // the stepped massing below is real, not a plate over a box.
        if (floor.footprintShape !== 'rectangle' && floor.notchCorner.startsWith('front')) {
          const cutFt = Math.min((fx1 - fx0) * 0.8, floor.notchWidthInches * IN);
          if (floor.notchCorner === 'front-left') x0 = Math.max(x0, fx0 + cutFt);
          else x1 = Math.min(x1, fx1 - cutFt);
        }
        const segW = x1 - x0;
        if (segW > 0.01) {
          const segWall = wallMat(ctx, color, finish, segW, yb - ya, ctx.floorMaterials?.[floor.index], x0 - fx0, ya - yBot);
          box(ctx, segWall, x0, ya, zFront - SKIN, segW, yb - ya, SKIN);
        }
      };
      for (const [rx0, rx1] of covered) {
        fill(cx, rx0);
        cx = Math.max(cx, rx1);
      }
      fill(cx, fx1);
    }
    // Side return walls where this floor is narrower/wider than plot edge.
    if (Math.abs(fx0) > 0.08) box(ctx, wall, fx0, y0, 0, SKIN, clearH, zFront, { name: 'SideReturnWallL' });
    if (Math.abs(fx1 - W) > 0.08) box(ctx, wall, fx1 - SKIN, y0, 0, SKIN, clearH, zFront, { name: 'SideReturnWallR' });
    // v17.94 L return/back walls or slant diagonal wall from the true
    // footprint polygon (any corner). The void stays empty.
    if (floor.footprintShape !== 'rectangle') {
      const poly = footprintPolygon(floor, D * 12);
      for (const e of innerPolygonEdges(poly, floor.leftInches, floor.rightInches, 0, D * 12 - floor.frontSetbackInches))
        edgeBox3d(ctx, wall, e.a.x * IN, e.a.z * IN, e.b.x * IN, e.b.z * IN, y0, clearH, SKIN,
          floor.footprintShape === 'slant-cut' ? 'SlantDiagonalWall' : 'NotchReturnWall');
    }
    // Slab above this floor. v17.94: when slabFollowsFootprint and the
    // governing floor is cut, the slab is the extruded footprint
    // polygon — it never spans the notch/slant void like a terrace.
    const bandY = floor.ceilingLevelInches * IN;
    const sx0 = floor.slabLeftInches * IN;
    const sx1 = floor.slabRightInches * IN;
    const slabFrontZ = zFront + floor.slabFrontProjectionInches * IN;
    const gov = slabGoverningFloor(floor, model.floors[floor.index + 1]);
    if (gov) {
      const poly = slabPolygon(floor, model.floors[floor.index + 1], D * 12);
      polySlab3d(ctx, flatMat(ctx, SLAB_COLOR, 0.6), poly, bandY, slabH, 'SlabPolygon');
      const fascia = flatMat(ctx, '#FFFFFF', 0.55);
      for (let i2 = 0; i2 < poly.length; i2++) {
        const a = poly[i2], b = poly[(i2 + 1) % poly.length];
        edgeBox3d(ctx, fascia, a.x * IN, a.z * IN, b.x * IN, b.z * IN, bandY + slabH - 0.07, 0.07, 0.09, 'SlabFasciaPolygon');
      }
      if (floor.slabSoffit === 'wood')
        polySlab3d(ctx, texturedMat(ctx, 'wood', '#8A5A33', sx1 - sx0, slabFrontZ, 0.7), poly, bandY - 0.06, 0.06, 'WoodSoffitPolygon');
    } else {
      box(ctx, flatMat(ctx, SLAB_COLOR, 0.6), sx0, bandY, -0.18, sx1 - sx0, slabH, slabFrontZ + 0.18, { name: 'SlabBand' });
      if (floor.slabSoffit === 'wood') {
        box(ctx, texturedMat(ctx, 'wood', '#8A5A33', sx1 - sx0, slabFrontZ, 0.7), sx0, bandY - 0.06, 0, sx1 - sx0, 0.06, slabFrontZ, { cast: false, name: 'WoodSoffitUnderside' });
      } else if (floor.slabSoffit === 'curved') {
        const r = Math.max(0.18, slabH);
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, sx1 - sx0, 20, 1, false, 0, Math.PI), flatMat(ctx, '#C9A87C', 0.75));
        cyl.rotation.z = Math.PI / 2; cyl.rotation.y = Math.PI / 2;
        cyl.position.set((sx0 + sx1) / 2, bandY, slabFrontZ - r);
        cyl.name = 'CurvedSoffit'; cyl.castShadow = true; cyl.receiveShadow = true;
        addObj(ctx, cyl);
      }
      const fasciaGroove = flatMat(ctx, '#B9C2CC', 0.8);
      box(ctx, fasciaGroove, sx0 + 0.12, bandY + slabH * 0.22, slabFrontZ + 0.01, (sx1 - sx0) - 0.24, 0.055, 0.04, { cast: false, name: 'SlabDripGroove' });
      box(ctx, flatMat(ctx, '#FFFFFF', 0.55), sx0 - 0.02, bandY + slabH - 0.07, -0.2, (sx1 - sx0) + 0.04, 0.07, slabFrontZ + 0.23, { cast: false, name: 'SlabTopBevel' });
      for (let jx = sx0 + 4; jx < sx1 - 1; jx += 4)
        box(ctx, fasciaGroove, jx - 0.03, bandY + 0.05, slabFrontZ + 0.01, 0.06, slabH - 0.1, 0.04, { cast: false, name: 'SlabControlJoint' });
      for (const sx of [sx0 - 0.02, sx1 - 0.02]) {
        box(ctx, fasciaGroove, sx, bandY + slabH * 0.22, 0.12, 0.04, 0.055, D - 0.24, { cast: false, name: 'SlabSideDripGroove' });
        for (let jz = 4; jz < D - 1; jz += 4)
          box(ctx, fasciaGroove, sx, bandY + 0.05, jz - 0.03, 0.04, slabH - 0.1, 0.06, { cast: false, name: 'SlabSideControlJoint' });
      }
    }
    });
  }

  // --- Detail layer (scene-level, not placed elements / not in BOQ) ---
  // 3ds-Max-style richness Zeeshan asked to improvise in (2026-12-10):
  // rainwater downpipes at both front corners + warm cove light strip
  // tucked under every slab band (his warm cove/wall-washer language).
  withGroup(ctx, 'Detail_Layer', () => {
    const pipeMat = flatMat(ctx, '#E8E4DA', 0.6);
    const pipeH = model.terraceLevelInches * IN;
    const pipeXs = [0.45, W - 0.45].filter((px) =>
      !model.floors.some((f) => f.footprintShape !== 'rectangle' &&
        ((px < W / 2 && f.notchCorner === 'front-left') || (px > W / 2 && f.notchCorner === 'front-right'))));
    for (const px of pipeXs) {
      cylinder(ctx, pipeMat, px, plinthH, D + 0.32, 0.16, 0.16, pipeH - plinthH, 12, {
        name: 'Downpipe',
      });
      for (let cy = plinthH + 3; cy < pipeH - 1; cy += 6) {
        cylinder(ctx, flatMat(ctx, '#9AA3AD', 0.45, 0.6), px, cy, D + 0.32, 0.2, 0.2, 0.14, 12, {
          name: 'DownpipeClamp',
        });
      }
    }
    const coveMat = glowMat(ctx); // warm cove glow under every slab band
    for (const floor of model.floors) {
      const bandY = floor.ceilingLevelInches * IN;
      const sx0 = floor.slabLeftInches * IN;
      const sx1 = floor.slabRightInches * IN;
      const zFront = D - floor.frontSetbackInches * IN;
      const slabFrontZ = zFront + floor.slabFrontProjectionInches * IN;
      const govC = slabGoverningFloor(floor, model.floors[floor.index + 1]);
      const coveIv = govC ? cutIntervalOnSide(govC, 'front', W * 12, D * 12) : null;
      const coveX0 = coveIv && coveIv.start <= 1 ? coveIv.end * IN + 0.3 : sx0 + 0.3;
      const coveX1 = coveIv && coveIv.start > 1 ? coveIv.start * IN - 0.3 : sx1 - 0.3;
      if (coveX1 - coveX0 > 0.8) box(ctx, coveMat, coveX0, bandY - 0.14, slabFrontZ - 0.12, coveX1 - coveX0, 0.09, 0.09, { cast: false, name: 'CoveLightStrip' });
      for (const sx of govC ? [] : [sx0 - 0.06, sx1 - 0.03]) {
        box(ctx, coveMat, sx, bandY - 0.14, 0.3, 0.09, 0.09, Math.max(0.5, slabFrontZ - 0.6), { cast: false, name: 'CoveLightSideReturn' });
      }
    }
  });

  // Plinth band, proud of the wall, slightly darker ground-floor colour.
  // v17.94: cut ground floor -> plinth is the footprint polygon, so no
  // plinth slab fills the SW void either.
  if (plinthH > 0) {
    withGroup(ctx, 'Plinth', () => {
    const ground = ctx.floorColors[0] ?? DEFAULT_WALL_COLOR;
    if (model.floors[0] && model.floors[0].footprintShape !== 'rectangle') {
      polySlab3d(ctx, flatMat(ctx, shadeHex(ground, 0.78), 0.9),
        footprintPolygon(model.floors[0], D * 12), 0, plinthH, 'PlinthPolygon');
    } else {
      box(ctx, flatMat(ctx, shadeHex(ground, 0.78), 0.9), -0.15, 0, -0.15, W + 0.3, plinthH, D + 0.32, { name: 'PlinthBand' });
      box(ctx, flatMat(ctx, '#E8EDF3', 0.65), -0.19, plinthH - 0.16, -0.19, W + 0.38, 0.16, D + 0.4, { name: 'PlinthCoping' });
      box(ctx, flatMat(ctx, '#8A94A3', 0.85), 0.1, plinthH - 0.28, D + 0.17, W - 0.2, 0.06, 0.04, { cast: false, name: 'PlinthDripGroove' });
      for (const sx of [-0.17, W + 0.13])
        box(ctx, flatMat(ctx, '#8A94A3', 0.85), sx, plinthH - 0.28, 0.1, 0.04, 0.06, D - 0.2, { cast: false, name: 'PlinthSideDripGroove' });
    }
    });
  }

  // Terrace floor (visible from above / aerial). v17.94: cut top floor
  // -> terrace paving follows the footprint, never spans the void.
  withGroup(ctx, 'Terrace', () => {
  const terraceY = model.terraceLevelInches * IN;
  const topF = model.floors[model.floors.length - 1];
  if (topF.footprintShape !== 'rectangle') {
    polySlab3d(ctx, texturedMat(ctx, 'paving', '#D8D5CE', W, D, 0.95),
      footprintPolygon(topF, D * 12), terraceY, 0.12, 'TerraceFloorPolygon');
  } else {
    box(ctx, texturedMat(ctx, 'paving', '#D8D5CE', W, D, 0.95),
      topF.slabLeftInches * IN, terraceY, 0, topF.slabWidthInches * IN, 0.35,
      D - topF.frontSetbackInches * IN + topF.slabFrontProjectionInches * IN,
      { cast: false, name: 'TerraceFloor' });
  }
  });
}

/** True outer wall plane Z for an element (respects per-floor front setbacks). */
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

function computeFaceZ(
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

/** Kinds whose screen gaps must open into the room (jaali / vents). */
const SCREEN_OPENING_KINDS = [
  'jaali-screen',
  'diamond-jaali-panel',
  'leaf-jaali-screen',
  'brick-jaali-panel',
  'sandstone-jaali-panel',
  'metal-mesh-panel',
  'ventilator-block',
  'voronoi-cnc-jali',
];

/** Projecting window kinds with their own body: the wall behind stays
 *  solid (bay/oriel/corner/skylight geometry closes the opening). */
const PROJECTING_WINDOW_KINDS = [
  'box-bay-window',
  'square-bay-window',
  'oriel-window',
  'corner-l-window',
  'corner-window-wrap',
  'skylight-window',
];

/**
 * Stage 6: an element cuts a REAL opening when it is a rect window/door
 * or a jaali/vent screen — including when it sits on a cladding panel
 * (the panel is cut analytically too, see panelSlab). Arched and round
 * openings cut the rect, then a Shape-with-holes spandrel restores the
 * shaped head. Own analytic geometry only; no CSG library.
 */
function isOpeningElement(el: FacadeElement): boolean {
  if (isBalconyWallCutKind(el.kind)) return true; // v17.91 40/42 balconies cut
  if (SCREEN_OPENING_KINDS.includes(el.kind)) return true;
  const cat = ELEMENT_CATEGORY_BY_KIND[el.kind];
  if (cat !== 'windows' && cat !== 'doors') return false;
  if (PROJECTING_WINDOW_KINDS.includes(el.kind)) return false;
  return true;
}

function computeOpenings(elements: readonly FacadeElement[]): OpeningRect[] {
  return elements.filter(isOpeningElement).map((el) => ({
    x0: el.xInches * IN,
    y0: el.yInches * IN,
    x1: (el.xInches + el.widthInches) * IN,
    y1: (el.yInches + el.heightInches) * IN,
  }));
}

function computeOpeningIds(elements: readonly FacadeElement[]): Set<string> {
  return new Set(elements.filter(isOpeningElement).map((el) => el.id));
}

/** Side wall skin (local side coords) with real holes for side openings. */
function buildSideSkin(ctx: BuildCtx, openings: OpeningRect[]): void {
  const { model, depth: D } = ctx;
  const W = model.plotWidthInches * IN;
  const SKIN = 0.78;
  // Per-floor envelope (v17.11): side/rear skins follow the same signed
  // edges as the front — a set-back penthouse steps in on ALL sides and a
  // cantilever floor stands proud — instead of plot-edge planes.
  const fm = ctx.frontModel ?? model;
  const frontW = fm.plotWidthInches * IN;
  for (const floor of model.floors) {
    const ff = fm.floors[floor.index] ?? floor;
    const fx0 = ff.leftInches * IN, fx1 = ff.rightInches * IN;
    const fSet = ff.frontSetbackInches * IN;
    // Local x-range of this skin + local z of its outer face.
    let envX0 = 0, envX1 = W, skinZ = D - SKIN;
    if (ctx.side === 'rear') { envX0 = fx0; envX1 = fx1; }
    else if (ctx.side === 'right') { envX0 = fSet; envX1 = D; skinZ = fx1 - SKIN; }
    else if (ctx.side === 'left') { envX0 = 0; envX1 = D - fSet; skinZ = frontW - fx0 - SKIN; }
    // v17.94: side/rear skin stops at the cut void on this face.
    if (ctx.side !== 'front' && ff.footprintShape !== 'rectangle') {
      const depthIn = model.plotWidthInches;
      const iv = cutIntervalOnSide(ff, ctx.side ?? 'front', frontW * 12, depthIn);
      if (iv) {
        if (iv.start <= 1) envX0 = Math.max(envX0, iv.end * IN);
        else envX1 = Math.min(envX1, iv.start * IN);
      }
    }
    const y0 = floor.floorLevelInches * IN;
    const clearH = floor.clearHeightInches * IN;
    const color = ctx.floorColors[floor.index] ?? DEFAULT_WALL_COLOR;
    const finish = ctx.floorFinishes?.[floor.index];
    const yBot = y0;
    const yTop = y0 + clearH;
    const rects = openings
      .map((r) => ({
        x0: Math.max(envX0, r.x0 - 0.1),
        y0: Math.max(yBot, r.y0 - 0.1),
        x1: Math.min(envX1, r.x1 + 0.1),
        y1: Math.min(yTop, r.y1 + 0.1),
      }))
      .filter((r) => r.x1 > r.x0 && r.y1 > r.y0 && r.y0 < yTop && r.y1 > yBot);
    const ys = [
      ...new Set([yBot, yTop, ...rects.flatMap((r) => [r.y0, r.y1])]),
    ].sort((a, b) => a - b);
    for (let i = 0; i < ys.length - 1; i++) {
      const ya = ys[i];
      const yb = ys[i + 1];
      if (yb - ya < 0.01) continue;
      const covered = rects
        .filter((r) => r.y0 <= ya + 0.01 && r.y1 >= yb - 0.01)
        .map((r) => [r.x0, r.x1] as const)
        .sort((a, b) => a[0] - b[0]);
      let cx = envX0;
      const fill = (x0: number, x1: number) => {
        const segW = x1 - x0;
        if (segW > 0.01) {
          const segWall = wallMat(ctx, color, finish, segW, yb - ya, ctx.floorMaterials?.[floor.index], x0 - envX0, ya - yBot);
          box(ctx, segWall, x0, ya, skinZ, segW, yb - ya, SKIN + 0.02, {
            name: 'SideWallSkin',
          });
        }
      };
      for (const [rx0, rx1] of covered) {
        fill(cx, rx0);
        cx = Math.max(cx, rx1);
      }
      fill(cx, envX1);
    }
    // v17.21 blank-side articulation (scene detail only, no BOQ/2D change):
    // string courses + corner piers so an undesigned side is not a flat
    // grey slab in Corner view. Designed sides (openings) untouched.
    if (openings.length === 0 && ctx.side !== 'front') {
      const groove = flatMat(ctx, shadeHex(color, 0.82), 0.9);
      const pier = flatMat(ctx, SLAB_COLOR, 0.7);
      const faceZ = skinZ + SKIN + 0.02;
      for (const fy of [0.34, 0.68]) {
        box(ctx, groove, envX0 + 0.4, y0 + clearH * fy, faceZ, Math.max(1, envX1 - envX0 - 0.8), 0.09, 0.05, { cast: false, name: 'SideStringCourse' });
      }
      box(ctx, pier, envX0, y0, faceZ - 0.02, 0.55, clearH, 0.1, { cast: false, name: 'SideCornerPier' });
      box(ctx, pier, envX1 - 0.55, y0, faceZ - 0.02, 0.55, clearH, 0.1, { cast: false, name: 'SideCornerPier' });
    }
  }
}

/**
 * Parapet styles — 3D follows each style's OWN 2D rule from
 * ElevationCanvas.tsx (proportions of the 3'-3" parapet height, counts
 * scaling with plot width exactly as the 2D formula does), so the 2D
 * elevation and the 3D view always agree (Zeeshan, 2026-12-08):
 *  - simple: solid wall, coping groove 2.5" below the top.
 *  - layered-cornice: 3 stepped tiers (14% / 15% / 13% of height) at the
 *    top, lower reveal line at 22% from the base.
 *  - decorative: coping 16% + frieze band 50% with diamond motifs,
 *    count = max(4, floor(width / 16")).
 *  - horizontal-bands: fascia bands 24% at top, 16% at 36%, 16% at 64%.
 *  - three-block: coping 14% + exactly 3 square blocks at 22% / 50% / 78%,
 *    block = min(64% of inner height, 12% of width).
 *  - cutout: coping 14% + square sky cutouts 14" (capped at 50% of inner
 *    height), side pad 14", pitch max(2.1 x square, 28"), count clamped
 *    3..24 — real through-holes.
 *  - ms-louvered-parapet: dark MS louver bays, bay count =
 *    clamp(round(width / 48"), 2, 10), 10 angled blades, posts 2.8".
 *  - terrace-parapet-coping: cream masonry, coping 5.2", recessed panel
 *    bays count = clamp(round(width / 52"), 2, 8).
 *  - parapet-with-cutout: cream masonry, coping 4.5", rectangular cutouts
 *    count = clamp(round(width / 46"), 2, 8) (7 at 28 ft), side piers
 *    5.5% of width, mid piers 4.8% — real through-holes.
 *  - roof-railing-parapet: dwarf masonry wall + coping sill + MS railing
 *    (48% of height), posts = clamp(round(width / 40") + 1, 3, 12),
 *    4 balusters per bay. No glass (2D has none).
 */
function buildParapet(ctx: BuildCtx, style: ParapetStyle, parapetColors?: ParapetColors): void {
  return withGroup(ctx, `Parapet_${style}`, () => {
    const { model } = ctx;
    const W = model.plotWidthInches * IN;
    // v17.90: parapet depth = building depth minus top-floor front
    // setback, runs INSIDE the footprint (rear z=0, front z=D). The old
    // group z=-setback shift put the front right but floated the rear
    // and side runs setback-feet BEHIND the rear wall.
    const D = Math.max(4, ctx.depth
      - (model.floors[model.floors.length - 1]?.frontSetbackInches ?? 0) * IN);
    // Parapet sits on the TOP floor envelope (penthouse setback/cantilever),
    // same transform as 2D — not full plot width.
    if (ctx.currentGroup) {
      ctx.currentGroup.position.x = model.topFloorLeftInches * IN;
      ctx.currentGroup.scale.x = model.topFloorWidthInches / Math.max(1, model.plotWidthInches);
      ctx.currentGroup.position.z = 0;
    }
    const tY = model.terraceLevelInches * IN;
    const pH = (model.parapetTopInches - model.terraceLevelInches) * IN; // 3.25 ft
    const th = 0.75; // parapet wall thickness
    const topY = tY + pH;
    // 2D parapet fills are fixed colours (white / cream / MS grey),
    // independent of the floor colour — match them exactly.
    const white = flatMat(ctx, '#FFFFFF', 0.85);
    const copingMat = flatMat(ctx, '#F1F5F9', 0.6);
    const cream = flatMat(ctx, '#F4EFE4', 0.9);
    const creamCoping = flatMat(ctx, '#DFD8CA', 0.75);
    const msDark = flatMat(ctx, '#3A3F47', 0.5, 0.6);
    const msMid = flatMat(ctx, '#4E5560', 0.5, 0.6);

    // v17.94 cut top floor: parapet follows the footprint perimeter and
    // stops/turns at the notch/slant — never spans the void.
    const topFloorP = model.floors[model.floors.length - 1];
    if (topFloorP && topFloorP.footprintShape !== 'rectangle') {
      if (ctx.currentGroup) { ctx.currentGroup.position.set(0, 0, 0); ctx.currentGroup.scale.set(1, 1, 1); }
      const poly = parapetPolygon(topFloorP, ctx.depth * 12);
      const cx = poly.reduce((a, q) => a + q.x, 0) / poly.length * IN;
      const cz = poly.reduce((a, q) => a + q.z, 0) / poly.length * IN;
      for (let i2 = 0; i2 < poly.length; i2++) {
        const a = poly[i2], b = poly[(i2 + 1) % poly.length];
        edgeBox3d(ctx, cream, a.x * IN, a.z * IN, b.x * IN, b.z * IN, tY, pH, th, 'ParapetPolygon', { x: cx, z: cz });
        if (style === 'layered-cornice') {
          edgeBox3d(ctx, copingMat, a.x * IN, a.z * IN, b.x * IN, b.z * IN, tY + pH - 0.42, 0.16, th + 0.15, 'ParapetCorniceTier', { x: cx, z: cz });
          edgeBox3d(ctx, cream, a.x * IN, a.z * IN, b.x * IN, b.z * IN, tY + pH - 0.24, 0.1, th + 0.07, 'ParapetCorniceTier', { x: cx, z: cz });
        }
        edgeBox3d(ctx, copingMat, a.x * IN, a.z * IN, b.x * IN, b.z * IN, tY + pH, 0.15, th + 0.2, 'ParapetCopingPolygon', { x: cx, z: cz });
      }
      return;
    }

    const perimeter = (
      material: THREE.Material,
      y: number,
      h: number,
      over: number,
      name = 'Coping'
    ) => {
      // Four strips around the parapet top — never a solid slab over the
      // terrace.
      const strip = th + over * 2;
      box(ctx, material, -over, y, D - th - over, W + over * 2, h, strip, { name });
      box(ctx, material, -over, y, -over, W + over * 2, h, strip, { name });
      box(ctx, material, -over, y, -over, strip, h, D + over * 2, { name });
      box(ctx, material, W - th - over, y, -over, strip, h, D + over * 2, { name });
      if (name === 'Coping' || name === 'CopingSill') {
        // Coping vendor detail: front drip groove under the cap, stone
        // joint ticks every ~4 ft and a slim top bevel strip.
        const drip = flatMat(ctx, '#94A3B8', 0.85);
        box(ctx, drip, 0.08, y - 0.09, D + over - 0.02, W - 0.16, 0.055, 0.05, { cast: false, name: 'CopingDripGroove' });
        for (let jx = 4; jx < W - 1; jx += 4) {
          box(ctx, drip, jx - 0.03, y + 0.02, D + over - 0.01, 0.06, Math.max(0.05, h - 0.04), 0.045, { cast: false, name: 'WallCopingJoint' });
        }
        box(ctx, material, -over - 0.02, y + h - 0.045, D - th - over - 0.02, W + over * 2 + 0.04, 0.045, strip + 0.04, { cast: false, name: 'CopingBevel' });
        // Coping returns: drip groove + joints wrap both side parapets.
        for (const sx of [-over - 0.03, W + over - 0.02]) {
          box(ctx, drip, sx, y - 0.09, 0.08, 0.05, 0.055, D - 0.16, { cast: false, name: 'CopingSideDripGroove' });
          for (let jz = 4; jz < D - 1; jz += 4) {
            box(ctx, drip, sx, y + 0.02, jz - 0.03, 0.045, Math.max(0.05, h - 0.04), 0.06, { cast: false, name: 'CopingSideJoint' });
          }
        }
      }
    };
    const solidSidesBack = (material: THREE.Material, y = tY, h = pH, skipSides = false, skipBack = false) => {
      if (!skipSides) {
        box(ctx, material, 0, y, 0, th, h, D, { name: 'ParapetSide' });
        box(ctx, material, W - th, y, 0, th, h, D, { name: 'ParapetSide' });
      }
      if (!skipBack) box(ctx, material, 0, y, 0, W, h, th, { name: 'ParapetBack' });
    };
    const solidFront = (material: THREE.Material, y = tY, h = pH) => {
      box(ctx, material, 0, y, D - th, W, h, th, { name: 'ParapetFront' });
    };

    // --- Side parapet returns: the chosen style reads on Left AND Right
    // elevations too (2D side canvas draws the same parapet style across
    // the side width), with counts scaled by depth D like the front rule.
    const sideReturns = () => {
      const plate = (
        material: THREE.Material,
        z0: number,
        y: number,
        len: number,
        h: number,
        proud: number,
        name: string
      ) => {
        box(ctx, material, -proud, y, z0, proud + 0.02, h, len, { cast: false, name });
        box(ctx, material, W - 0.02, y, z0, proud + 0.02, h, len, { cast: false, name });
      };
      const sideWall = (
        material: THREE.Material,
        z0: number,
        y: number,
        len: number,
        h: number,
        name = 'ParapetSide'
      ) => {
        if (len <= 0.01 || h <= 0.01) return;
        box(ctx, material, 0, y, z0, th, h, len, { name });
        box(ctx, material, W - th, y, z0, th, h, len, { name });
      };
      const grooveMat = flatMat(ctx, '#64748B', 0.8);
      if (style === 'simple') {
        plate(grooveMat, 0, topY - 2.5 * IN, D, 0.05, 0.04, 'CopingSideGroove');
      } else if (style === 'layered-cornice') {
        plate(grooveMat, 0, tY + pH * 0.22, D, 0.05, 0.04, 'RevealSideLine');
      } else if (style === 'decorative') {
        const copingH = pH * 0.16;
        const bandH = pH * 0.5;
        const bandY = topY - copingH - bandH;
        const count = Math.max(4, Math.floor((D * 12) / 16));
        const bandMat = mat(ctx, `parapet-motif-side|${count}`, () =>
          new THREE.MeshStandardMaterial({
            color: '#FFFFFF',
            map: tiled('motif', count, 1),
            roughness: 0.8,
            envMapIntensity: 0.5,
          })
        );
        plate(bandMat, 0, bandY, D, bandH, 0.14, 'DecorativeSideFrieze');
        plate(grooveMat, 0, bandY - pH * 0.08, D, 0.05, 0.04, 'FriezeSideRail');
      } else if (style === 'horizontal-bands') {
        plate(flatMat(ctx, '#1E293B', 0.85), 0, tY + pH * 0.09, D, 0.05, 0.04, 'ShadowSideGroove');
      } else if (style === 'three-block') {
        const copingH = pH * 0.14;
        const innerH = pH - copingH;
        const block = Math.min(innerH * 0.64, D * 0.12);
        const by = tY + (innerH - block) / 2;
        for (const r of [0.22, 0.5, 0.78]) {
          plate(flatMat(ctx, '#D7E0EA', 0.7), D * r - block / 2, by, block, block, 0.14, 'ParapetSideBlock');
          const pad = block * 0.18;
          plate(flatMat(ctx, '#F8FAFC', 0.75), D * r - block / 2 + pad, by + pad, block - pad * 2, block - pad * 2, 0.2, 'ParapetSideBlockInner');
        }
      } else if (style === 'cutout') {
        const copingH = pH * 0.14;
        const innerH = pH - copingH;
        const sq = Math.min(innerH * 0.5, 14 * IN);
        const sidePad = Math.max(sq * 0.9, 14 * IN);
        const usable = Math.max(sq, D - sidePad * 2);
        const pitch = Math.max(sq * 2.1, 28 * IN);
        const count = Math.max(3, Math.min(24, Math.floor((usable + (pitch - sq)) / pitch)));
        const gap = count > 1 ? (usable - count * sq) / (count - 1) : 0;
        const cutY = tY + (innerH - sq) / 2;
        sideWall(white, 0, tY, D, cutY - tY);
        sideWall(white, 0, cutY + sq, D, topY - copingH - (cutY + sq));
        let prev = 0;
        for (let i = 0; i < count; i++) {
          const cz = sidePad + i * (sq + gap);
          sideWall(white, prev, cutY, cz - prev, sq, 'ParapetSidePier');
          prev = cz + sq;
        }
        sideWall(white, prev, cutY, D - prev, sq, 'ParapetSidePier');
      } else if (style === 'ms-louvered-parapet') {
        const copingH = 3.2 * IN;
        const baseH = 2.5 * IN;
        const innerY = tY + baseH;
        const innerH = pH - copingH - baseH;
        const bayCount = Math.max(2, Math.min(10, Math.round(D / 4)));
        const postW = 2.8 * IN;
        const bayW = (D - postW * (bayCount + 1)) / bayCount;
        // shrink backing visual: blades + posts proud of both side faces
        for (let b = 0; b < bayCount; b++) {
          const bz = postW + b * (bayW + postW);
          for (let si = 0; si < 10; si++) {
            const sy = innerY + ((si + 0.5) * innerH) / 10;
            plate(msMid, bz, sy - 0.05, bayW, 0.1, 0.3, 'LouverSideBlade');
          }
        }
        for (let i = 0; i <= bayCount; i++) {
          plate(msDark, i * (bayW + postW), innerY, postW, innerH, 0.36, 'LouverSidePost');
        }
        sideWall(msDark, 0, tY, D, baseH, 'LouverSideBase');
      } else if (style === 'terrace-parapet-coping') {
        const copingH = 5.2 * IN;
        const baseH = 3 * IN;
        const bodyY = tY + baseH;
        const bodyH = pH - copingH - baseH;
        const bayCount = Math.max(2, Math.min(8, Math.round(D / (52 * IN))));
        const padZ = Math.max(5 * IN, D * 0.035);
        const padY = Math.max(3.2 * IN, bodyH * 0.18);
        const gapZ = Math.max(4.5 * IN, padZ * 0.75);
        const bayW = (D - padZ * 2 - gapZ * (bayCount - 1)) / bayCount;
        const bayH = bodyH - padY * 2;
        const panelMat = flatMat(ctx, shadeHex('#F4EFE4', 0.93), 0.9);
        const mould = flatMat(ctx, '#94A3B8', 0.85);
        for (let i = 0; i < bayCount; i++) {
          const bz = padZ + i * (bayW + gapZ);
          plate(panelMat, bz, bodyY + padY, bayW, bayH, 0.08, 'ParapetSidePanelBay');
          plate(mould, bz, bodyY + padY + bayH - 0.05, bayW, 0.05, 0.14, 'ParapetSidePanelMould');
          plate(mould, bz, bodyY + padY, bayW, 0.05, 0.14, 'ParapetSidePanelMould');
        }
      } else if (style === 'parapet-with-cutout') {
        const copingH = 4.5 * IN;
        const baseH = 3 * IN;
        const bodyY = tY + baseH;
        const bodyH = pH - copingH - baseH;
        const count = Math.max(2, Math.min(8, Math.round(D / (46 * IN))));
        const sidePier = Math.max(6 * IN, D * 0.055);
        const midPier = Math.max(5.5 * IN, D * 0.048);
        const cutW = (D - sidePier * 2 - midPier * (count - 1)) / count;
        const cutY = bodyY + bodyH * 0.22;
        const cutH = bodyH * (1 - 0.22 - 0.26);
        sideWall(cream, 0, bodyY, D, cutY - bodyY);
        sideWall(cream, 0, cutY + cutH, D, bodyY + bodyH - (cutY + cutH));
        let prev = 0;
        for (let i = 0; i < count; i++) {
          const cz = sidePier + i * (cutW + midPier);
          sideWall(cream, prev, cutY, cz - prev, cutH, 'ParapetSidePier');
          prev = cz + cutW;
        }
        sideWall(cream, prev, cutY, D - prev, cutH, 'ParapetSidePier');
        sideWall(creamCoping, 0, tY, D, baseH, 'ParapetSideBase');
      } else if (style === 'roof-railing-parapet') {
        const railingH = pH * 0.48;
        const copingH = Math.max(2.8 * IN, pH * 0.11);
        const railY = topY - railingH;
        const botRailY = railY + railingH * 0.16;
        const ms = flatMat(ctx, '#2F3640', 0.45, 0.65);
        plate(ms, 0.2, botRailY, D - 0.4, Math.max(1.5 * IN, railingH * 0.09), 0.1, 'SideBottomRail');
        for (let pz = 1.2; pz < D - 0.4; pz += 0.85) {
          plate(ms, pz, botRailY, 0.07, railingH * 0.72, 0.08, 'SideBaluster');
        }
      }
    };


    // --- Rear parapet return: same style detail on the rear face so the
    // Rear Elevation 2D and 3D agree (cutouts/louvers are real holes).
    const rearReturn = () => {
      const groove = flatMat(ctx, '#64748B', 0.8);
      if (style === 'simple') {
        box(ctx, groove, 0, topY - 2.5 * IN, -0.06, W, 0.05, 0.06, { cast: false, name: 'CopingRearGroove' });
      } else if (style === 'layered-cornice') {
        box(ctx, groove, 0, tY + pH * 0.22, -0.06, W, 0.05, 0.06, { cast: false, name: 'RevealRearLine' });
      } else if (style === 'decorative') {
        const copingH = pH * 0.16; const bandH = pH * 0.5; const bandY = topY - copingH - bandH;
        const count = Math.max(4, Math.floor((W * 12) / 16));
        const bandMat = mat(ctx, `parapet-motif|${count}`, () => new THREE.MeshStandardMaterial({ color: '#FFFFFF', map: tiled('motif', count, 1), roughness: 0.8, envMapIntensity: 0.5 }));
        box(ctx, bandMat, 0, bandY, -0.16, W, bandH, 0.16, { name: 'DecorativeRearFrieze' });
        box(ctx, groove, 0, bandY - pH * 0.08, -0.06, W, 0.05, 0.06, { cast: false, name: 'FriezeRearRail' });
      } else if (style === 'horizontal-bands') {
        box(ctx, flatMat(ctx, '#1E293B', 0.85), 0, tY + pH * 0.09, -0.06, W, 0.05, 0.06, { cast: false, name: 'ShadowRearGroove' });
      } else if (style === 'three-block') {
        const copingH = pH * 0.14; const innerH = pH - copingH;
        const block = Math.min(innerH * 0.64, W * 0.12); const by = tY + (innerH - block) / 2;
        for (const r of [0.22, 0.5, 0.78]) {
          const bx = W * r - block / 2;
          box(ctx, flatMat(ctx, '#D7E0EA', 0.7), bx, by, -0.12, block, block, 0.16, { name: 'ParapetRearBlock' });
          const pad = block * 0.18;
          box(ctx, flatMat(ctx, '#F8FAFC', 0.75), bx + pad, by + pad, -0.19, block - pad * 2, block - pad * 2, 0.07, { cast: false, name: 'ParapetRearBlockInner' });
        }
      } else if (style === 'cutout') {
        const copingH = pH * 0.14; const innerH = pH - copingH;
        const sq = Math.min(innerH * 0.5, 14 * IN);
        const sidePad = Math.max(sq * 0.9, 14 * IN);
        const usableW = Math.max(sq, W - sidePad * 2);
        const pitch = Math.max(sq * 2.1, 28 * IN);
        const count = Math.max(3, Math.min(24, Math.floor((usableW + (pitch - sq)) / pitch)));
        const gap = count > 1 ? (usableW - count * sq) / (count - 1) : 0;
        const cutY = tY + (innerH - sq) / 2;
        box(ctx, white, 0, tY, 0, W, cutY - tY, th, { name: 'ParapetRear' });
        box(ctx, white, 0, cutY + sq, 0, W, topY - copingH - (cutY + sq), th, { name: 'ParapetRear' });
        let prev = 0;
        for (let i = 0; i < count; i++) {
          const cx = sidePad + i * (sq + gap);
          box(ctx, white, prev, cutY, 0, cx - prev, sq, th, { name: 'ParapetRearPier' });
          prev = cx + sq;
        }
        box(ctx, white, prev, cutY, 0, W - prev, sq, th, { name: 'ParapetRearPier' });
      } else if (style === 'ms-louvered-parapet') {
        const copingH = 3.2 * IN; const baseH = 2.5 * IN;
        const innerY = tY + baseH; const innerH = pH - copingH - baseH;
        const bayCount = Math.max(2, Math.min(10, Math.round(W / 4)));
        const postW = 2.8 * IN; const bayW = (W - postW * (bayCount + 1)) / bayCount;
        for (let b = 0; b < bayCount; b++) {
          const bx = postW + b * (bayW + postW);
          for (let sIdx = 0; sIdx < 10; sIdx++) {
            const sy = innerY + ((sIdx + 0.5) * innerH) / 10;
            const blade = box(ctx, msMid, bx, sy - 0.05, 0.28, bayW, 0.1, 0.42, { cast: false, name: 'LouverRearBlade' });
            blade.rotation.x = 0.65;
          }
        }
        for (let i = 0; i <= bayCount; i++) box(ctx, msDark, i * (bayW + postW), innerY, 0.22, postW, innerH, 0.34, { name: 'LouverRearPost' });
        box(ctx, msDark, 0, tY, 0, W, baseH, th, { name: 'LouverRearBase' });
      } else if (style === 'terrace-parapet-coping') {
        const copingH = 5.2 * IN; const baseH = 3 * IN;
        const bodyY = tY + baseH; const bodyH = pH - copingH - baseH;
        const bayCount = Math.max(2, Math.min(8, Math.round(W / (52 * IN))));
        const padX = Math.max(5 * IN, W * 0.035); const padY = Math.max(3.2 * IN, bodyH * 0.18);
        const gapX = Math.max(4.5 * IN, padX * 0.75);
        const bayW = (W - padX * 2 - gapX * (bayCount - 1)) / bayCount; const bayH = bodyH - padY * 2;
        const panelMat = flatMat(ctx, shadeHex('#F4EFE4', 0.93), 0.9);
        const mould = flatMat(ctx, '#94A3B8', 0.85);
        for (let i = 0; i < bayCount; i++) {
          const bx = padX + i * (bayW + gapX); const by = bodyY + padY;
          box(ctx, panelMat, bx, by, -0.1, bayW, bayH, 0.09, { cast: false, name: 'ParapetRearPanelBay' });
          box(ctx, mould, bx, by + bayH - 0.05, -0.15, bayW, 0.05, 0.05, { cast: false });
          box(ctx, mould, bx, by, -0.15, bayW, 0.05, 0.05, { cast: false });
          box(ctx, mould, bx, by, -0.15, 0.05, bayH, 0.05, { cast: false });
          box(ctx, mould, bx + bayW - 0.05, by, -0.15, 0.05, bayH, 0.05, { cast: false });
        }
      } else if (style === 'parapet-with-cutout') {
        const copingH = 4.5 * IN; const baseH = 3 * IN;
        const bodyY = tY + baseH; const bodyH = pH - copingH - baseH;
        const count = Math.max(2, Math.min(8, Math.round(W / (46 * IN))));
        const sidePier = Math.max(6 * IN, W * 0.055); const midPier = Math.max(5.5 * IN, W * 0.048);
        const cutW = (W - sidePier * 2 - midPier * (count - 1)) / count;
        const cutY = bodyY + bodyH * 0.22; const cutH = bodyH * (1 - 0.22 - 0.26);
        box(ctx, cream, 0, bodyY, 0, W, cutY - bodyY, th, { name: 'ParapetRear' });
        box(ctx, cream, 0, cutY + cutH, 0, W, bodyY + bodyH - (cutY + cutH), th, { name: 'ParapetRear' });
        let prev = 0;
        for (let i = 0; i < count; i++) {
          const cx = sidePier + i * (cutW + midPier);
          box(ctx, cream, prev, cutY, 0, cx - prev, cutH, th, { name: 'ParapetRearPier' });
          prev = cx + cutW;
        }
        box(ctx, cream, prev, cutY, 0, W - prev, cutH, th, { name: 'ParapetRearPier' });
        box(ctx, creamCoping, 0, tY, 0, W, baseH, th, { name: 'ParapetRearBase' });
      } else if (style === 'roof-railing-parapet') {
        const railingH = pH * 0.48;
        const copingH = Math.max(2.8 * IN, pH * 0.11);
        const railY = topY - railingH;
        const handrailH = Math.max(2.2 * IN, railingH * 0.14);
        const botRailH = Math.max(1.5 * IN, railingH * 0.09);
        const botRailY = railY + railingH * 0.16;
        const postW = Math.max(2 * IN, Math.min(4.2 * IN, W * 0.015));
        const postCount = Math.max(3, Math.min(12, Math.round(W / (40 * IN)) + 1));
        const ms = flatMat(ctx, '#2F3640', 0.45, 0.65);
        const zRail = th / 2;
        box(ctx, ms, 0, topY - handrailH, zRail - 0.09, W, handrailH, 0.18, { name: 'RearHandrail' });
        box(ctx, ms, postW * 0.6, botRailY, zRail - 0.07, W - postW * 1.2, botRailH, 0.14, { name: 'RearBottomRail' });
        const postXs: number[] = [];
        for (let i = 0; i < postCount; i++) {
          const px = postW * 0.6 + ((W - postW * 2.2) * i) / Math.max(1, postCount - 1);
          postXs.push(px);
          box(ctx, ms, px, railY, zRail - postW / 2, postW, railingH - handrailH, postW, { name: 'RearRailingPost' });
        }
        for (let b = 0; b < postXs.length - 1; b++) {
          const innerStart = postXs[b] + postW; const innerSpan = postXs[b + 1] - innerStart;
          for (let k = 1; k <= 4; k++) {
            const bx = innerStart + (innerSpan * k) / 5;
            box(ctx, ms, bx - postW * 0.2, botRailY, zRail - postW * 0.2, postW * 0.4, topY - handrailH - botRailY, postW * 0.4, { cast: false, name: 'RearBaluster' });
          }
        }
      }
    };

    if (style === 'simple') {
      solidFront(white);
      solidSidesBack(white);
      // Coping groove 2.5" below the top + slim cap within the height.
      const grooveY = topY - 2.5 * IN;
      box(ctx, flatMat(ctx, '#64748B', 0.8), 0, grooveY, D - 0.03, W, 0.05, 0.06, {
        cast: false,
        name: 'CopingGroove',
      });
      perimeter(copingMat, topY - 0.14, 0.14, 0.06);
      sideReturns();
      rearReturn();
      return;
    }

    if (style === 'layered-cornice') {
      solidFront(white);
      solidSidesBack(white);
      const t1 = pH * 0.14;
      const t2 = pH * 0.15;
      const t3 = pH * 0.13;
      // Stepped tiers, top tier projecting furthest (2D insets grow downward).
      perimeter(flatMat(ctx, '#E2E8F0', 0.65), topY - t1 - t2 - t3, t3, 0.1, 'CorniceTier');
      perimeter(flatMat(ctx, '#F1F5F9', 0.6), topY - t1 - t2, t2, 0.22, 'CorniceTier');
      perimeter(white, topY - t1, t1, 0.36, 'CorniceTier');
      // Lower reveal moulding line at 22% from the base.
      box(ctx, flatMat(ctx, '#64748B', 0.8), 0, tY + pH * 0.22, D - 0.03, W, 0.05, 0.06, {
        cast: false,
        name: 'RevealLine',
      });
      sideReturns();
      rearReturn();
      return;
    }

    if (style === 'decorative') {
      solidFront(white);
      solidSidesBack(white);
      const copingH = pH * 0.16;
      const bandH = pH * 0.5;
      const bandY = topY - copingH - bandH;
      perimeter(flatMat(ctx, '#F4F6FA', 0.6), topY - copingH, copingH, 0.1);
      // Diamond frieze: count = max(4, floor(width / 16")) — one textured
      // band mesh (motif texture repeats per cell) keeps mesh count low.
      const count = Math.max(4, Math.floor((W * 12) / 16));
      const bandMat = mat(ctx, `parapet-motif|${count}`, () =>
        new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          map: tiled('motif', count, 1),
          roughness: 0.8,
          envMapIntensity: 0.5,
        })
      );
      box(ctx, bandMat, 0, bandY, D - 0.02, W, bandH, 0.16, {
        name: 'DecorativeFrieze',
      });
      // Lower dividing rail below the band.
      box(ctx, flatMat(ctx, '#64748B', 0.8), 0, bandY - pH * 0.08, D - 0.03, W, 0.05, 0.06, {
        cast: false,
        name: 'FriezeRail',
      });
      sideReturns();
      rearReturn();
      return;
    }

    if (style === 'horizontal-bands') {
      solidFront(white);
      solidSidesBack(white);
      const bandA = flatMat(ctx, '#E6ECF3', 0.65);
      const bandB = flatMat(ctx, '#F1F5F9', 0.65);
      // Top fascia 24%, middle 16% starting at 36%, lower 16% at 64%
      // (measured from the top in 2D).
      perimeter(bandA, topY - pH * 0.24, pH * 0.24, 0.14, 'RooflineBand');
      perimeter(bandB, topY - pH * 0.52, pH * 0.16, 0.1, 'RooflineBand');
      perimeter(bandA, topY - pH * 0.8, pH * 0.16, 0.1, 'RooflineBand');
      box(ctx, flatMat(ctx, '#1E293B', 0.85), 0, tY + pH * 0.09, D - 0.03, W, 0.05, 0.06, {
        cast: false,
        name: 'ShadowGroove',
      });
      sideReturns();
      rearReturn();
      return;
    }

    if (style === 'three-block') {
      solidFront(white);
      solidSidesBack(white);
      const copingH = pH * 0.14;
      perimeter(copingMat, topY - copingH, copingH, 0.1);
      const innerH = pH - copingH;
      const block = Math.min(innerH * 0.64, W * 0.12);
      const by = tY + (innerH - block) / 2;
      const blockMat = flatMat(ctx, '#D7E0EA', 0.7);
      const innerMat = flatMat(ctx, '#F8FAFC', 0.75);
      for (const r of [0.22, 0.5, 0.78]) {
        const bx = W * r - block / 2;
        box(ctx, blockMat, bx, by, D - 0.04, block, block, 0.16, {
          name: 'ParapetBlock',
        });
        const pad = block * 0.18;
        box(ctx, innerMat, bx + pad, by + pad, D + 0.14, block - pad * 2, block - pad * 2, 0.07, {
          cast: false,
          name: 'ParapetBlockInner',
        });
      }
      sideReturns();
      rearReturn();
      return;
    }

    if (style === 'cutout') {
      const copingH = pH * 0.14;
      const innerH = pH - copingH;
      const sq = Math.min(innerH * 0.5, 14 * IN);
      const sidePad = Math.max(sq * 0.9, 14 * IN);
      const usableW = Math.max(sq, W - sidePad * 2);
      const pitch = Math.max(sq * 2.1, 28 * IN);
      const count = Math.max(
        3,
        Math.min(24, Math.floor((usableW + (pitch - sq)) / pitch))
      );
      const gap = count > 1 ? (usableW - count * sq) / (count - 1) : 0;
      const cutY = tY + (innerH - sq) / 2;
      // Front wall with REAL square through-holes (strips + piers).
      box(ctx, white, 0, tY, D - th, W, cutY - tY, th, { name: 'ParapetFront' });
      box(ctx, white, 0, cutY + sq, D - th, W, topY - copingH - (cutY + sq), th, {
        name: 'ParapetFront',
      });
      const lining = flatMat(ctx, '#94A3B8', 0.9);
      let prev = 0;
      for (let i = 0; i < count; i++) {
        const cx = sidePad + i * (sq + gap);
        box(ctx, white, prev, cutY, D - th, cx - prev, sq, th, {
          name: 'ParapetPier',
        });
        // Top soffit reveal inside the opening (2D thickness strip).
        box(ctx, lining, cx, cutY + sq - 0.07, D - th, sq, 0.07, th, {
          cast: false,
          name: 'CutoutSoffit',
        });
        prev = cx + sq;
      }
      box(ctx, white, prev, cutY, D - th, W - prev, sq, th, {
        name: 'ParapetPier',
      });
      solidSidesBack(white, tY, pH, true, true);
      perimeter(copingMat, topY - copingH, copingH, 0.1);
      sideReturns();
      rearReturn();
      return;
    }

    if (style === 'ms-louvered-parapet') {
      const copingH = 3.2 * IN;
      const baseH = 2.5 * IN;
      const innerY = tY + baseH;
      const innerH = pH - copingH - baseH;
      const bayCount = Math.max(2, Math.min(10, Math.round(W / 4)));
      const postW = 2.8 * IN;
      const bayW = (W - postW * (bayCount + 1)) / bayCount;
      const slatCount = 10;
      // Angled horizontal blades per bay.
      for (let b = 0; b < bayCount; b++) {
        const bx = postW + b * (bayW + postW);
        for (let sIdx = 0; sIdx < slatCount; sIdx++) {
          const sy = innerY + ((sIdx + 0.5) * innerH) / slatCount;
          const blade = box(ctx, msMid, bx, sy - 0.05, D - th + 0.3, bayW, 0.1, 0.42, {
            cast: false,
            name: 'LouverBlade',
          });
          blade.rotation.x = -0.65;
        }
      }
      // Vertical MS posts.
      for (let i = 0; i <= bayCount; i++) {
        box(ctx, msDark, i * (bayW + postW), innerY, D - th + 0.18, postW, innerH, 0.34, {
          name: 'LouverPost',
        });
      }
      // Base kerb + top coping bar (overhangs, 2D).
      box(ctx, msDark, 0, tY, D - th, W, baseH, th, { name: 'LouverBase' });
      perimeter(msMid, topY - copingH, copingH, 0.12);
      solidSidesBack(white, tY, pH, true, true);
      sideReturns();
      rearReturn();
      return;
    }

    if (style === 'terrace-parapet-coping') {
      const copingH = 5.2 * IN;
      const baseH = 3 * IN;
      const bodyY = tY + baseH;
      const bodyH = pH - copingH - baseH;
      solidFront(cream, bodyY, bodyH);
      solidSidesBack(cream);
      box(ctx, cream, 0, tY, D - th, W, baseH, th, { name: 'ParapetBase' });
      // Recessed panel bays: count = clamp(round(width / 52"), 2, 8).
      const bayCount = Math.max(2, Math.min(8, Math.round(W / (52 * IN))));
      const padX = Math.max(5 * IN, W * 0.035);
      const padY = Math.max(3.2 * IN, bodyH * 0.18);
      const gapX = Math.max(4.5 * IN, padX * 0.75);
      const bayW = (W - padX * 2 - gapX * (bayCount - 1)) / bayCount;
      const bayH = bodyH - padY * 2;
      const panelMat = flatMat(ctx, shadeHex('#F4EFE4', 0.93), 0.9);
      const mould = flatMat(ctx, '#94A3B8', 0.85);
      for (let i = 0; i < bayCount; i++) {
        const bx = padX + i * (bayW + gapX);
        const by = bodyY + padY;
        box(ctx, panelMat, bx, by, D + 0.01, bayW, bayH, 0.09, {
          cast: false,
          name: 'ParapetPanelBay',
        });
        box(ctx, mould, bx, by + bayH - 0.05, D + 0.1, bayW, 0.05, 0.05, { cast: false });
        box(ctx, mould, bx, by, D + 0.1, bayW, 0.05, 0.05, { cast: false });
        box(ctx, mould, bx, by, D + 0.1, 0.05, bayH, 0.05, { cast: false });
        box(ctx, mould, bx + bayW - 0.05, by, D + 0.1, 0.05, bayH, 0.05, { cast: false });
      }
      perimeter(cream, topY - copingH, copingH, 0.16);
      sideReturns();
      rearReturn();
      return;
    }

    if (style === 'parapet-with-cutout') {
      const copingH = 4.5 * IN;
      const baseH = 3 * IN;
      const bodyY = tY + baseH;
      const bodyH = pH - copingH - baseH;
      const count = Math.max(2, Math.min(8, Math.round(W / (46 * IN))));
      const sidePier = Math.max(6 * IN, W * 0.055);
      const midPier = Math.max(5.5 * IN, W * 0.048);
      const cutW = (W - sidePier * 2 - midPier * (count - 1)) / count;
      const cutY = bodyY + bodyH * 0.22;
      const cutH = bodyH * (1 - 0.22 - 0.26);
      // Masonry front with REAL rectangular through-cutouts.
      box(ctx, cream, 0, bodyY, D - th, W, cutY - bodyY, th, {
        name: 'ParapetFront',
      });
      box(ctx, cream, 0, cutY + cutH, D - th, W, bodyY + bodyH - (cutY + cutH), th, {
        name: 'ParapetFront',
      });
      const reveal = flatMat(ctx, '#B8B0A1', 0.9);
      let prev = 0;
      for (let i = 0; i < count; i++) {
        const cx = sidePier + i * (cutW + midPier);
        box(ctx, cream, prev, cutY, D - th, cx - prev, cutH, th, {
          name: 'ParapetPier',
        });
        // Soffit + jamb reveals inside the cutout.
        box(ctx, reveal, cx, cutY + cutH - 0.08, D - th, cutW, 0.08, th, {
          cast: false,
          name: 'CutoutReveal',
        });
        box(ctx, reveal, cx, cutY, D - th, 0.08, cutH, th, {
          cast: false,
          name: 'CutoutReveal',
        });
        prev = cx + cutW;
      }
      box(ctx, cream, prev, cutY, D - th, W - prev, cutH, th, {
        name: 'ParapetPier',
      });
      box(ctx, creamCoping, 0, tY, D - th, W, baseH, th, {
        name: 'ParapetBase',
      });
      solidSidesBack(cream, tY, pH, true, true);
      perimeter(creamCoping, topY - copingH, copingH, 0.12);
      sideReturns();
      rearReturn();
      return;
    }


    // Parapet Designs 01-07 (v17.18): same fractions as 2D Parapet7Svg —
    // wings 72%, piers 88%, central raised panel 100% proud of the wings.
    if (isParapet7(style)) {
      const s = resolveParapet7(style, parapetColors)!;
      const M = (c: string, r = 0.85) => flatMat(ctx, c, r);
      const wingH = pH * 0.72, pierH = pH * 0.88, pierW = W * 0.085;
      const cx0 = W * 0.33, cw = W * 0.34;
      const zF = D - th; // front wall face plane
      solidSidesBack(M(s.wing), tY, wingH);
      // wings (recessed) + grooved/slatted inset panels
      for (const [wx, ww] of [[pierW, cx0 - pierW], [cx0 + cw, W - pierW - cx0 - cw]] as const) {
        box(ctx, M(s.wing), wx, tY, zF, ww, wingH, th, { name: 'Parapet7Wing' });
        const ix = wx + ww * 0.07, iw = ww * 0.86, iy = tY + wingH * 0.14, ih = wingH * 0.68;
        if (s.detail === 'slat-wings' || s.detail === 'wood-slat-centre') {
          box(ctx, M(parapetShade(s.accent,-0.55), 0.6), ix, iy, D - 0.04, iw, ih, 0.08, { cast: false, name: 'Parapet7SlatPanel' });
          for (let i = 0; i < 6; i++) box(ctx, M(parapetShade(s.accent,-0.25), 0.55), ix + iw * 0.05, iy + ih * (0.1 + i * 0.15), D + 0.04, iw * 0.9, ih * 0.07, 0.05, { cast: false });
        } else {
          box(ctx, M(s.wing), ix, iy, D - 0.02, iw, ih, 0.06, { cast: false, name: 'Parapet7WingPanel' });
          for (let i = 0; i < 3; i++) box(ctx, M(s.groove), ix + iw * 0.08, iy + ih * (0.2 + i * 0.3), D + 0.04, iw * 0.84, 0.045, 0.04, { cast: false });
        }
        if (s.detail === 'wood-slits' || s.detail === 'arch-diamond')
          box(ctx, M(s.centre, 0.7), wx + ww * 0.4, tY + wingH * 0.2, D - 0.02, ww * 0.2, wingH * 0.56, 0.1, { cast: false, name: 'Parapet7WoodPanel' });
        if (s.detail === 'gold-bars') {
          box(ctx, M(s.accent, 0.35), wx + ww * 0.42, tY + wingH * 0.34, D - 0.02, ww * 0.16, wingH * 0.3, 0.1, { cast: false });
          box(ctx, M(parapetShade(s.centre,-0.15)), wx + ww * 0.45, tY + wingH * 0.38, D + 0.06, ww * 0.1, wingH * 0.22, 0.05, { cast: false });
        }
        box(ctx, M(s.coping, 0.65), wx - 0.06, tY + wingH - pH * 0.055, zF - 0.08, ww + 0.12, pH * 0.055, th + 0.2, { name: 'Parapet7WingCoping' });
      }
      // side piers, proud, with warm wall light
      const lamp = mat(ctx, `parapet7-lamp|${s.light}`, () => new THREE.MeshStandardMaterial({ color: parapetShade(s.light!, 0.45), emissive: s.light, emissiveIntensity: 1.6, roughness: 0.4 }));
      for (const px of [0, W - pierW]) {
        box(ctx, M(s.pier), px, tY, zF - 0.06, pierW, pierH, th + 0.18, { name: 'Parapet7Pier' });
        box(ctx, M(s.detail === 'gold-bars' ? s.accent : s.coping, 0.6), px - 0.07, tY + pierH - pH * 0.055, zF - 0.14, pierW + 0.14, pH * 0.055, th + 0.32, { name: 'Parapet7PierCoping' });
        box(ctx, lamp, px + pierW / 2 - 0.07, tY + pierH * 0.55, D + 0.14, 0.14, 0.2, 0.08, { cast: false, name: 'Parapet7Light' });
        if (s.detail === 'gold-tree') for (const f of [0.25, 0.45, 0.65])
          box(ctx, M(s.accent, 0.35), px + pierW * f, tY + pierH * 0.18, D + 0.1, Math.max(0.05, pierW * 0.09), pierH * 0.62, 0.05, { cast: false });
        if (s.detail === 'slat-wings') for (const f of [0.3, 0.5, 0.7])
          box(ctx, M(parapetShade(s.pier,-0.45)), px + pierW * f - 0.035, tY + pierH * 0.25, D + 0.1, 0.07, pierH * 0.5, 0.05, { cast: false });
      }
      // central raised panel, proudest plane
      box(ctx, M(s.centreFrame), cx0, tY, zF - 0.1, cw, pH, th + 0.34, { name: 'Parapet7Centre' });
      box(ctx, M(s.coping, 0.6), cx0 - 0.08, topY - pH * 0.055, zF - 0.18, cw + 0.16, pH * 0.055, th + 0.5, { name: 'Parapet7CentreCoping' });
      const ix = cx0 + cw * 0.1, iw = cw * 0.8, iy = tY + pH * 0.12, ih = pH * 0.72, zP = D + 0.24;
      if (s.detail === 'arch-diamond') {
        box(ctx, M(s.centre, 0.7), cx0 + cw * 0.22, tY + pH * 0.09, zP - 0.06, cw * 0.56, pH * 0.62, 0.1, { cast: false, name: 'Parapet7Arch' });
        const arch = new THREE.Mesh(new THREE.CylinderGeometry(cw * 0.28, cw * 0.28, 0.1, 24, 1, false, 0, Math.PI), M(s.centre, 0.7));
        arch.rotation.x = Math.PI / 2; arch.rotation.z = Math.PI;
        arch.position.set(W / 2, tY + pH * 0.71, zP - 0.01); arch.name = 'Parapet7ArchTop'; addObj(ctx, arch);
        const dia = box(ctx, M(parapetShade(s.accent,0.55), 0.5), W / 2 - cw * 0.06, tY + pH * 0.47, zP + 0.04, cw * 0.12, cw * 0.12, 0.05, { cast: false, name: 'Parapet7Diamond' });
        dia.rotation.z = Math.PI / 4;
        for (const fx of [cx0 + cw * 0.08, cx0 + cw * 0.87]) box(ctx, lamp, fx, iy, zP, cw * 0.05, ih, 0.05, { cast: false, name: 'Parapet7LightStrip' });
      } else if (s.detail === 'gold-tree') {
        box(ctx, M(s.centre, 0.7), ix, iy, zP - 0.06, iw, ih, 0.08, { cast: false, name: 'Parapet7CentrePanel' });
        box(ctx, M(s.accent, 0.35), W / 2 - 0.045, tY + pH * 0.14, zP + 0.03, 0.09, pH * 0.5, 0.05, { cast: false, name: 'Parapet7TreeTrunk' });
        for (const d of [-1, 1]) {
          const br = box(ctx, M(s.accent, 0.35), W / 2 + d * cw * 0.09, tY + pH * 0.58, zP + 0.03, cw * 0.2, 0.07, 0.05, { cast: false, name: 'Parapet7TreeBranch' });
          br.rotation.z = d * 0.6;
        }
        for (const f of [-0.2, -0.1, 0, 0.1, 0.2])
          box(ctx, M(s.accent, 0.35), W / 2 + cw * f - 0.06, tY + pH * (0.72 - Math.abs(f) * 0.3), zP + 0.03, 0.12, 0.12, 0.05, { cast: false });
        for (const fx of [cx0 + cw * 0.04, cx0 + cw * 0.925]) box(ctx, M(s.accent, 0.35), fx, iy, zP, cw * 0.035, ih, 0.05, { cast: false });
      } else if (s.detail === 'stone-centre') {
        for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++)
          box(ctx, M(r % 2 ? parapetShade(s.centre,0.18) : parapetShade(s.centre,-0.12), 0.9), ix + (iw / 3) * c + 0.03, iy + (ih / 4) * r + 0.03, zP - 0.06, iw / 3 - 0.06, ih / 4 - 0.06, 0.1, { cast: false, name: 'Parapet7Stone' });
        for (const fx of [cx0 + cw * 0.16, cx0 + cw * 0.84]) box(ctx, lamp, fx - 0.07, tY + pH * 0.5, zP + 0.06, 0.14, 0.2, 0.08, { cast: false, name: 'Parapet7Light' });
      } else if (s.detail === 'wood-slat-centre') {
        for (let i = 0; i < 9; i++)
          box(ctx, M(i % 2 ? parapetShade(s.centre,-0.15) : parapetShade(s.centre,0.15), 0.7), ix + (iw / 9) * i + 0.02, iy, zP - 0.06, iw / 9 - 0.04, ih, 0.1, { cast: false, name: 'Parapet7WoodSlat' });
        box(ctx, lamp, W / 2 - 0.07, tY + pH * 0.52, zP + 0.06, 0.14, 0.2, 0.08, { cast: false, name: 'Parapet7Light' });
      } else {
        box(ctx, M(s.centre, 0.7), ix, iy, zP - 0.06, iw, ih, 0.1, { cast: false, name: 'Parapet7CentrePanel' });
        if (s.detail === 'wood-slits') {
          for (const f of [0.38, 0.5, 0.62]) box(ctx, M(parapetShade(s.centre,-0.55)), cx0 + cw * f - cw * 0.02, iy + ih * 0.08, zP + 0.04, cw * 0.04, ih * 0.84, 0.05, { cast: false });
          box(ctx, lamp, W / 2 - 0.07, tY + pH * 0.62, zP + 0.06, 0.14, 0.2, 0.08, { cast: false, name: 'Parapet7Light' });
        } else if (s.detail === 'slat-wings') {
          for (let i = 0; i < 4; i++) box(ctx, M(s.groove), ix + iw * 0.05, iy + ih * (0.18 + i * 0.2), zP + 0.04, iw * 0.9, 0.05, 0.04, { cast: false });
          for (const f of [0.32, 0.5, 0.68]) box(ctx, M(s.accent), W / 2 - cw * 0.07, tY + pH * (1 - f) - pH * 0.035, zP + 0.04, cw * 0.14, pH * 0.07, 0.05, { cast: false });
        } else { /* gold-bars */
          for (const f of [0.38, 0.5, 0.62]) box(ctx, M(s.accent, 0.35), cx0 + cw * f - cw * 0.025, iy + ih * 0.12, zP + 0.04, cw * 0.05, ih * 0.76, 0.05, { cast: false, name: 'Parapet7GoldBar' });
        }
      }
      // plinth + rear/side groove so returns read finished
      box(ctx, M(parapetShade(s.coping,-0.25)), 0, tY, zF - 0.04, W, pH * 0.09, th + 0.14, { name: 'Parapet7Plinth' });
      box(ctx, M(s.groove), 0, tY + wingH * 0.55, -0.05, W, 0.05, 0.05, { cast: false, name: 'Parapet7RearGroove' });
      perimeter(M(s.coping, 0.65), tY + wingH - pH * 0.055, pH * 0.055, 0.08, 'Parapet7WingCopingRing');
      return;
    }

    // roof-railing-parapet: dwarf masonry wall + coping sill + MS railing.
    const railingH = pH * 0.48;
    const copingH = Math.max(2.8 * IN, pH * 0.11);
    const copingY = topY - railingH - copingH;
    const dwarfH = copingY - tY;
    solidFront(cream, tY, dwarfH);
    solidSidesBack(cream, tY, dwarfH);
    perimeter(creamCoping, copingY, copingH, 0.1, 'CopingSill');
    const ms = flatMat(ctx, '#2F3640', 0.45, 0.65);
    const railY = copingY + copingH;
    const handrailH = Math.max(2.2 * IN, railingH * 0.14);
    const botRailH = Math.max(1.5 * IN, railingH * 0.09);
    const botRailY = railY + railingH * 0.16;
    const postW = Math.max(2 * IN, Math.min(4.2 * IN, W * 0.015));
    const postCount = Math.max(
      3,
      Math.min(12, Math.round(W / (40 * IN)) + 1)
    );
    const zRail = D - th / 2;
    // Handrail + bottom runner.
    box(ctx, ms, 0, topY - handrailH, zRail - 0.09, W, handrailH, 0.18, {
      name: 'Handrail',
    });
    box(ctx, ms, postW * 0.6, botRailY, zRail - 0.07, W - postW * 1.2, botRailH, 0.14, {
      name: 'BottomRail',
    });
    const postXs: number[] = [];
    for (let i = 0; i < postCount; i++) {
      const px =
        postW * 0.6 +
        ((W - postW * 2.2) * i) / Math.max(1, postCount - 1);
      postXs.push(px);
      box(ctx, ms, px, railY, zRail - postW / 2, postW, railingH - handrailH, postW, {
        name: 'RailingPost',
      });
      // Base plate on the coping sill.
      box(ctx, flatMat(ctx, '#475569', 0.6, 0.5), px - postW * 0.55, railY, zRail - postW * 1.05, postW * 2.1, copingH * 0.35, postW * 2.1, {
        cast: false,
        name: 'BasePlate',
      });
    }
    // 4 balusters per bay.
    for (let b = 0; b < postXs.length - 1; b++) {
      const innerStart = postXs[b] + postW;
      const innerSpan = postXs[b + 1] - innerStart;
      for (let k = 1; k <= 4; k++) {
        const bx = innerStart + (innerSpan * k) / 5;
        box(ctx, ms, bx - postW * 0.2, botRailY, zRail - postW * 0.2, postW * 0.4, topY - handrailH - botRailY, postW * 0.4, {
          cast: false,
          name: 'Baluster',
        });
      }
    }
    // Side returns: handrail + posts along both sides.
    for (const sx of [th / 2, W - th / 2]) {
      box(ctx, ms, sx - 0.09, topY - handrailH, 0, 0.18, handrailH, D, {
        name: 'SideHandrail',
      });
      for (let pz = 1.5; pz < D - 0.5; pz += 3.3) {
        box(ctx, ms, sx - postW / 2, railY, pz, postW, railingH - handrailH, postW, {
          name: 'RailingPost',
        });
      }
    }
    // Rear: dwarf wall (built above) + railing return in rearReturn().
    sideReturns();
    rearReturn();
  });
}

// --- Setting: plot, compound wall, trees -----------------------------------

function buildSetting(ctx: BuildCtx): void {
  const { model, depth: D } = ctx;
  // Corner Villa landscape pack replaces the default compound-wall setting:
  // planter beds / lawn / road elements provide their own front yard.
  const frontEls = (ctx.allElements ?? ctx.elements ?? []).filter(
    (e) => (e.side ?? 'front') === 'front'
  );
  const hasLandscape = frontEls.some((e) =>
    ['planter-bed', 'lawn-strip', 'road-curb', 'corner-wrap-balcony'].includes(e.kind)
  );
  const hasLandscapeTree = frontEls.some((e) => e.kind === 'landscape-tree');
  const hasUserCompound = frontEls.some(
    (e) => ELEMENT_CATEGORY_BY_KIND[e.kind] === 'gates-compound'
  );
  const W = model.plotWidthInches * IN;
  const rnd = mulberry(1234);

  // Plot bounds: 8 ft margins at sides/back, 26 ft front yard.
  const px0 = -8;
  const px1 = W + 8;
  const pz0 = -8;
  const pz1 = D + 26;

  // Base ground (muted sage) — big, receives shadows.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(680, 680),
    mat(ctx, 'site-ground-90', () => { const t = tiled('lawn', 90, 90); return new THREE.MeshStandardMaterial({ color: '#9AA48C', map: t, bumpMap: t, bumpScale: 0.35, roughness: 1, metalness: 0, envMapIntensity: 0.25 }); })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(W / 2, -0.02, (pz0 + pz1) / 2);
  ground.receiveShadow = true;
  ground.name = 'SiteGround';
  withGroup(ctx, 'Site_Ground', () => {
    addObj(ctx, ground);
  });

  // Lawn inside the plot.
  const lawn = new THREE.Mesh(
    new THREE.PlaneGeometry(px1 - px0, pz1 - pz0),
    mat(ctx, `site-lawn|${Math.round(px1 - px0)}x${Math.round(pz1 - pz0)}`, () => { const t = tiled('lawn', (px1 - px0) / 3.2, (pz1 - pz0) / 3.2); return new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 0.3, color: '#9FA98E', roughness: 1, metalness: 0 }); })
  );
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.set((px0 + px1) / 2, 0, (pz0 + pz1) / 2);
  lawn.receiveShadow = true;
  lawn.name = 'Lawn';
  withGroup(ctx, 'Site_Lawn', () => {
    addObj(ctx, lawn);
  });

  if (!hasLandscape) {
  // Paved forecourt in front of the building + path to the gate.
  withGroup(ctx, 'Site_Paving', () => {
  const pave = texturedMat(ctx, 'paving', '#B4AB99', 12, 12, 0.95);
  box(ctx, pave, -4, 0.02, D, W + 8, 0.06, 22, { cast: false, name: 'Forecourt' });
  // Path from gate to the main door line (centre of front).
  box(ctx, pave, W / 2 - 2.5, 0.02, D + 22, 5, 0.06, 4, { cast: false, name: 'Path' });
  // Dark stone border framing the forecourt (grounds the composition).
  const border = texturedMat(ctx, 'granite', '#4A4F57', 10, 2, 0.8);
  box(ctx, border, -4.3, 0.03, D - 0.3, W + 8.6, 0.07, 0.55, { cast: false, name: 'ForecourtBorder' });
  box(ctx, border, -4.3, 0.03, D + 21.75, W + 8.6, 0.07, 0.55, { cast: false, name: 'ForecourtBorder' });
  box(ctx, border, -4.3, 0.03, D, 0.55, 0.07, 22, { cast: false, name: 'ForecourtBorder' });
  box(ctx, border, W + 3.75, 0.03, D, 0.55, 0.07, 22, { cast: false, name: 'ForecourtBorder' });
  // Street beyond the gate: sidewalk, curb, asphalt, centre dashes.
  const asphalt = texturedMat(ctx, 'concrete', '#3C424B', 16, 5, 0.98);
  box(ctx, pave, px0 - 14, 0.02, pz1 + 0.6, px1 - px0 + 28, 0.09, 3.2, { cast: false, name: 'Sidewalk' });
  box(ctx, flatMat(ctx, '#CFC9BB', 0.9), px0 - 14, 0.05, pz1 + 3.8, px1 - px0 + 28, 0.3, 0.6, { cast: false, name: 'StreetCurb' });
  box(ctx, asphalt, px0 - 14, -0.03, pz1 + 4.4, px1 - px0 + 28, 0.08, 11, { cast: false, name: 'Street' });
  for (let dx = px0 - 10; dx < px1 + 12; dx += 5) {
    box(ctx, flatMat(ctx, '#E8E2D2', 0.85), dx, 0.06, pz1 + 9.6, 2.4, 0.03, 0.32, { cast: false, name: 'StreetDash' });
  }
  });

  // Plot outline (thin dark lines on the ground).
  const outlineMat = new THREE.LineBasicMaterial({ color: 0x64748b });
  const pts = [
    new THREE.Vector3(px0, 0.05, pz0),
    new THREE.Vector3(px1, 0.05, pz0),
    new THREE.Vector3(px1, 0.05, pz1),
    new THREE.Vector3(px0, 0.05, pz1),
    new THREE.Vector3(px0, 0.05, pz0),
  ];
  const outline = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(pts),
    outlineMat
  );
  outline.name = 'PlotOutline';
  withGroup(ctx, 'Site_PlotOutline', () => {
    addObj(ctx, outline);
  });

  // Compound wall + gate at the plot edge (hidden when the design has
  // its own compound/gate elements, so defaults never double/block them).
  const gateW = 9;
  const gateX0 = W / 2 - gateW / 2;
  const gateX1 = W / 2 + gateW / 2;
  if (!hasUserCompound) withGroup(ctx, 'Compound_Wall', () => {
  const wallH = 4;
  const wallTh = 0.6;
  const cWall = texturedMat(ctx, 'plaster', '#E2D8C4', 8, 4, 0.95);
  const pillarMat = texturedMat(ctx, 'stacked', '#A98F6E', 1.4, 4.5, 0.92);
  const addPillar = (x: number, z: number) => {
    box(ctx, pillarMat, x - 0.55, 0, z - 0.55, 1.1, wallH + 0.7, 1.1);
    box(ctx, flatMat(ctx, SLAB_COLOR, 0.6), x - 0.7, wallH + 0.7, z - 0.7, 1.4, 0.3, 1.4);
  };
  // Front wall, two runs either side of the gate.
  box(ctx, cWall, px0, 0, pz1 - wallTh / 2 - 0.3, gateX0 - px0, wallH, wallTh);
  box(ctx, cWall, gateX1, 0, pz1 - wallTh / 2 - 0.3, px1 - gateX1, wallH, wallTh);
  box(ctx, flatMat(ctx, SLAB_COLOR, 0.6), px0, wallH, pz1 - wallTh / 2 - 0.45, gateX0 - px0, 0.3, wallTh + 0.3);
  box(ctx, flatMat(ctx, SLAB_COLOR, 0.6), gateX1, wallH, pz1 - wallTh / 2 - 0.45, px1 - gateX1, 0.3, wallTh + 0.3);
  // Side walls, split around any side gate/compound elements so a side
  // gate sits in a real opening at the boundary line.
  const sideGateSpans = (side: 'left' | 'right') =>
    (ctx.allElements ?? [])
      .filter(
        (e) =>
          e.side === side &&
          ELEMENT_CATEGORY_BY_KIND[e.kind] === 'gates-compound'
      )
      .map((e) => {
        const a = e.xInches * IN;
        const b = (e.xInches + e.widthInches) * IN;
        return side === 'left' ? [a, b] : [D - b, D - a];
      })
      .sort((m, n) => m[0] - n[0]);
  const sideWallRun = (wx: number, side: 'left' | 'right') => {
    let cur = pz0;
    for (const [a, b] of sideGateSpans(side)) {
      if (a > cur) box(ctx, cWall, wx, 0, cur, wallTh, wallH, a - cur);
      cur = Math.max(cur, b);
    }
    if (cur < pz1) box(ctx, cWall, wx, 0, cur, wallTh, wallH, pz1 - cur);
  };
  sideWallRun(px0 - wallTh / 2, 'left');
  sideWallRun(px1 - wallTh / 2, 'right');
  for (let x = px0 + 8; x < px1; x += 8) addPillar(x, pz1 - 0.3);
  addPillar(gateX0, pz1 - 0.3);
  addPillar(gateX1, pz1 - 0.3);
  addPillar(px0, pz0);
  addPillar(px1, pz0);
  });

  // Simple metal gate (vertical bars) at the plot entrance.
  if (!hasUserCompound) withGroup(ctx, 'Gate', () => {
  const gateMetal = flatMat(ctx, '#2F3644', 0.45, 0.75);
  const gateZ = pz1 - 0.3;
  box(ctx, gateMetal, gateX0, 0.2, gateZ - 0.06, gateW, 0.18, 0.12, { name: 'GateBottomRail' });
  box(ctx, gateMetal, gateX0, 4.6, gateZ - 0.06, gateW, 0.18, 0.12, { name: 'GateTopRail' });
  for (let x = gateX0 + 0.5; x < gateX1; x += 0.75) {
    box(ctx, gateMetal, x, 0.2, gateZ - 0.06, 0.1, 4.4, 0.1, { name: 'GateBar' });
  }
  });

  } // end default compound setting
  // Low-poly trees on the lawn strips + planters near the entrance.
  const leafMats = ['#2F5D2E', '#3E7C3A', '#558F43', '#74AC58'].map((c) => flatMat(ctx, c, 0.98));
  if (!hasLandscapeTree) withGroup(ctx, 'Trees', () => {
  if (plantsOn(ctx)) {
    // Stage 10: parametric neem + palm setting trees (instanced leaves).
    for (const [mx, mz] of [[px0 + 3.2, D + 8], [px1 - 3.2, D + 14], [px1 - 3.4, pz0 + 4], [px0 + 3.0, pz0 + 6]] as const) {
      const mulch = new THREE.Mesh(new THREE.CircleGeometry(2.1, 24), flatMat(ctx, '#4A3A28', 1));
      mulch.rotation.x = -Math.PI / 2; mulch.position.set(mx, 0.04, mz); mulch.receiveShadow = true; mulch.name = 'TreeMulch';
      addObj(ctx, mulch);
    }
    addPlant(ctx, buildNeemTree(13.5, 9.5, 101), px0 + 3.2, 0, D + 8);
    addPlant(ctx, buildPalmTree(16, 9, 202), px1 - 3.2, 0, D + 14);
    addPlant(ctx, buildNeemTree(15, 10.5, 303), px1 - 3.4, 0, pz0 + 4);
    addPlant(ctx, buildPalmTree(12.5, 8, 404), px0 + 3.0, 0, pz0 + 6);
  } else {
  const trunkMat = texturedMat(ctx, 'wood', '#5A3D26', 1, 5, 0.98);
  const tree = (x: number, z: number, s: number) => {
    // Tapered trunk, 5 branches, layered foliage clusters with a dark
    // core and sunlit tips — a tree silhouette, not lollipop spheres.
    cylinder(ctx, trunkMat, x, 0, z, 0.2 * s, 0.38 * s, 4.6 * s, 9, { name: 'TreeTrunk' });
    const core = sphere(ctx, leafMats[0], x, 6.1 * s, z, 1.8 * s, 'TreeCanopyCore');
    core.scale.set(1.18, 0.92, 1.1);
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * Math.PI * 2 + rnd() * 0.7;
      const d = (1.15 + rnd() * 1.45) * s;
      const bx = x + Math.cos(a) * d;
      const bz = z + Math.sin(a) * d * 0.82;
      const by = (5.1 + rnd() * 1.9) * s;
      if (i < 5) barBetween3D(ctx, trunkMat, x, 4.1 * s, z, bx, by - 0.5 * s, bz, 0.15 * s, 'TreeBranch');
      const blob = sphere(ctx, leafMats[1 + (i % 3)], bx, by, bz, (1.0 + rnd() * 0.65) * s, 'TreeCanopy');
      blob.scale.set(1.2, 0.8, 1.05);
      blob.rotation.y = a;
    }
    const top = sphere(ctx, leafMats[3], x + 0.3 * s, 7.35 * s, z, 1.25 * s, 'TreeCanopyTop');
    top.scale.set(1.15, 0.82, 1.05);
  };
  tree(px0 + 3.2, D + 8, 1.15);
  tree(px1 - 3.2, D + 14, 1.0);
  tree(px1 - 3.4, pz0 + 4, 1.25);
  tree(px0 + 3.0, pz0 + 6, 0.9);
  }
  });

  // v17.21 setting depth: hedge rows inside compound + shrubs break the
  // flat lawn/compound read; muted distant tree line softens horizon.
  if (!hasLandscape && !hasUserCompound) withGroup(ctx, 'Hedges', () => {
    const hedgeMat = texturedMat(ctx, 'lawn', '#3E5236', 10, 2, 1);
    box(ctx, hedgeMat, px0 + 0.7, 0, pz0 + 1, 1.5, 2.1, pz1 - pz0 - 3, { name: 'HedgeLeft' });
    box(ctx, hedgeMat, px1 - 2.2, 0, pz0 + 1, 1.5, 2.1, pz1 - pz0 - 3, { name: 'HedgeRight' });
    box(ctx, hedgeMat, px0 + 1, 0, pz0 + 0.6, px1 - px0 - 2, 2.3, 1.5, { name: 'HedgeBack' });
    for (let hx = px0 + 3; hx < px1 - 2; hx += 4.2) shrub(ctx, hx, 1.15, pz1 - 2.2, 0.95);
  });
  // Distant blobs removed v17.21: read as pale cartoon hills in proof.

  // Planters flanking the entrance.
  if (!hasLandscape && !hasUserCompound) withGroup(ctx, 'Planters', () => {
  const planterMat = texturedMat(ctx, 'terracotta', '#B55D45', 2, 1.5, 0.9);
  for (const px of [2.2, W - 2.2]) {
    box(ctx, planterMat, px - 1, 0, D + 0.6, 2, 1.4, 1.4, { name: 'PlanterBox' });
    box(ctx, flatMat(ctx, '#3E2E20', 1), px - 0.9, 1.32, D + 0.72, 1.8, 0.14, 1.16, { cast: false, name: 'PlanterSoil' });
    shrub(ctx, px, 1.95, D + 1.3, 0.85);
  }
  });
}

// --- Elements ---------------------------------------------------------------

function elementDepthFt(el: FacadeElement): number {
  // Explicit push-pull projection wins (clamped as in elementSchema).
  if (typeof el.projectionInches === 'number' && Number.isFinite(el.projectionInches)) {
    return Math.max(0.05, Math.min(12, el.projectionInches * IN));
  }
  // Base from canonical schema tables with depthShadow stripped, so the
  // schema's own small depth bonus is not double-counted by the scale below.
  const base = schemaElementDepthFt({
    ...el,
    projectionInches: undefined,
    depthShadow: undefined,
  });
  if (typeof el.depthShadow === 'number' && Number.isFinite(el.depthShadow)) {
    // 0 = flush, 50 = 1.05x schema default, 100 = 1.65x deep relief.
    if (el.depthShadow === 0) return 0.08;
    const scale = 0.45 + (el.depthShadow / 100) * 1.2;
    return Math.max(0.1, base * scale);
  }
  return base;
}
function claddingMatFor(ctx: BuildCtx, el: FacadeElement): THREE.Material {
  const k = el.kind;
  const wFt = el.widthInches * IN;
  const hFt = el.heightInches * IN;
  // A named material swatch (2D renders its texture) wins over kind guessing.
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
  // Kind-faithful finishes (2D look per panel type).
  if (k === 'random-rubble-stone-panel')
    return texturedMat(ctx, 'rubble', customColor(el, '#CFC8BC'), wFt, hFt, 0.92);
  if (k === 'stacked-stone-panel')
    return texturedMat(ctx, 'stacked', customColor(el, '#C9BFA9'), wFt, hFt, 0.9);
  if (k === 'granite-panel')
    return texturedMat(ctx, 'granite', customColor(el, '#6B7280'), wFt, hFt, 0.45);
  if (k === 'acp-panel')
    return flatMat(ctx, customColor(el, '#B0B8C2'), 0.38, 0.35); // joints are geometry (2D count), texture would add its own
  if (k === 'kota-stone-panel')
    return flatMat(ctx, customColor(el, '#7A8B7E'), 0.6);
  if (k === 'concrete-board-panel')
    return flatMat(ctx, customColor(el, '#B7BDC2'), 0.9);
  if (k === 'cement-texture-panel')
    return flatMat(ctx, customColor(el, '#A6ABB0'), 0.95);
  if (k === 'leaf-jaali-screen')
    return flatMat(ctx, customColor(el, '#EDEDEA'), 0.9);
  if (k === 'metal-mesh-panel')
    return flatMat(ctx, customColor(el, '#8A94A3'), 0.55, 0.4);
  if (k === 'laminate-panel')
    return texturedMat(ctx, 'laminate', customColor(el, WOOD_COLOR), wFt, hFt, 0.5);
  if (k === 'wood-plank-cladding')
    return texturedMat(ctx, 'vwood', customColor(el, WOOD_COLOR), wFt, hFt, 0.68);
  if (k === 'wpc-wood-panel')
    return flatMat(ctx, customColor(el, '#9C6639'), 0.75);
  if (k === 'vertical-groove-panel')
    return flatMat(ctx, customColor(el, '#F4EFE4'), 0.85);
  if (
    k.includes('wood') ||
    k.includes('hpl') ||
    k.includes('wpc')
  ) {
    return texturedMat(ctx, 'vwood', customColor(el, WOOD_COLOR), wFt, hFt, 0.7);
  }
  if (k.includes('brick') && !k.includes('jaali')) {
    return texturedMat(ctx, 'brick', customColor(el, '#B55D45'), wFt, hFt, 0.9);
  }
  if (k.includes('terracotta') && !k.includes('jaali')) {
    return flatMat(ctx, customColor(el, '#B55D45'), 0.85);
  }
  if (k.includes('marble')) {
    return texturedMat(ctx, 'marble', customColor(el, '#E8E8E6'), wFt, hFt, 0.4);
  }
  if (k.includes('fluted')) {
    return flatMat(ctx, customColor(el, '#CBBFA9'), 0.85);
  }
  if (k.includes('horizontal-slat') || k.includes('horizontal-groove')) {
    return flatMat(ctx, customColor(el, '#E8E4DA'), 0.85);
  }
  if (k.includes('tile')) {
    return flatMat(ctx, customColor(el, '#DCCEB8'), 0.6);
  }
  if (k.includes('shingle')) {
    return texturedMat(ctx, 'shingle', customColor(el, '#8A7A68'), wFt, hFt, 0.9);
  }
  if (k.includes('jaali')) return flatMat(ctx, customColor(el, '#EDEDEA'), 0.9);
  if (k === 'sandstone-panel') return flatMat(ctx, customColor(el, '#C9A479'), 0.85);
  if (k === 'travertine-stone-panel') return flatMat(ctx, customColor(el, '#DDD1BC'), 0.85);
  if (k.includes('stone') || k.includes('kota') || k.includes('stacked')) {
    return texturedMat(ctx, 'stone', customColor(el, '#CFC8BC'), wFt, hFt, 0.85);
  }
  if (k.includes('acp') || k.includes('metal') || k.includes('laminate')) {
    return flatMat(ctx, customColor(el, '#9AA3AD'), 0.4, 0.6);
  }
  if (k.includes('cement') || k.includes('concrete')) {
    return texturedMat(ctx, 'plaster', customColor(el, '#C9C9C4'), wFt, hFt, 0.95);
  }
  return flatMat(ctx, customColor(el, DEFAULT_WALL_COLOR), 0.9);
}

/** Real perforated screen geometry: bars/leaves/holes only, NO backing plate.
 * Gaps are genuinely open to whatever is behind (wall opening, sky, room). */
function perforatedPanel(
  ctx: BuildCtx,
  x0: number, y0: number, z: number, w: number, h: number,
  pattern: 'diamond' | 'diamond-panel' | 'leaf' | 'brick' | 'sandstone' | 'breeze' | 'mesh' | 'perforated' | 'vbars',
  color: string, frameColor = color, depth = 0.22, centreDiamonds = true
): void {
  const mat = flatMat(ctx, color, 0.72, pattern === 'mesh' ? 0.55 : 0.08);
  const frameMat = flatMat(ctx, frameColor, 0.68, 0.08);
  const ft = Math.max(0.12, Math.min(0.3, Math.min(w, h) * 0.055));
  box(ctx, frameMat, x0, y0 + h - ft, z, w, ft, depth, { name: 'JaaliFrame' });
  box(ctx, frameMat, x0, y0, z, w, ft, depth, { name: 'JaaliFrame' });
  box(ctx, frameMat, x0, y0 + ft, z, ft, h - ft * 2, depth, { name: 'JaaliFrame' });
  box(ctx, frameMat, x0 + w - ft, y0 + ft, z, ft, h - ft * 2, depth, { name: 'JaaliFrame' });
  const ix = x0 + ft, iy = y0 + ft, iw = Math.max(0.2, w - ft * 2), ih = Math.max(0.2, h - ft * 2);
  if (pattern === 'diamond-panel') {
    const it = 0.045, iz = z + depth;
    box(ctx, frameMat, ix, iy + ih - it, iz, iw, it, 0.04, { cast: false, name: 'JaaliInnerFrame' });
    box(ctx, frameMat, ix, iy, iz, iw, it, 0.04, { cast: false, name: 'JaaliInnerFrame' });
    box(ctx, frameMat, ix, iy, iz, it, ih, 0.04, { cast: false, name: 'JaaliInnerFrame' });
    box(ctx, frameMat, ix + iw - it, iy, iz, it, ih, 0.04, { cast: false, name: 'JaaliInnerFrame' });
  }
  const clip = (x1:number,y1:number,x2:number,y2:number) => {
    let t0=0,t1=1; const dx=x2-x1, dy=y2-y1;
    for (const [p,q] of [[-dx,x1-ix],[dx,ix+iw-x1],[-dy,y1-iy],[dy,iy+ih-y1]] as const) {
      if (Math.abs(p)<1e-9) { if(q<0) return null; }
      else { const r=q/p; if(p<0){if(r>t1)return null; if(r>t0)t0=r;} else {if(r<t0)return null; if(r<t1)t1=r;} }
    }
    return [x1+dx*t0,y1+dy*t0,x1+dx*t1,y1+dy*t1] as const;
  };
  if (pattern === 'diamond' || pattern === 'diamond-panel' || pattern === 'mesh') {
    const cell = pattern === 'mesh' ? 0.43 : pattern === 'diamond-panel' ? 1 : 0.75;
    const cols = Math.max(1, Math.min(pattern==='mesh'?28:10, Math.round(iw / cell)));
    const rows = Math.max(1, Math.min(pattern==='mesh'?28:20, Math.round(ih / (pattern==='diamond-panel'?0.83:cell))));
    const cw = iw / cols, ch = ih / rows;
    const thick = pattern === 'mesh' ? 0.035 : Math.max(0.07, Math.min(cw, ch) * 0.17);
    for (let k = -rows; k <= cols + rows; k++) {
      for (const seg of [clip(ix+k*cw,iy,ix+(k+rows)*cw,iy+ih), clip(ix+k*cw,iy+ih,ix+(k+rows)*cw,iy)]) {
        if (!seg) continue;
        const bar = barBetween(ctx, mat, seg[0], seg[1], seg[2], seg[3], z + depth*0.25, thick, depth*0.55, 'JaaliLatticeBar');
        bar.castShadow = true;
      }
    }
    if (pattern !== 'mesh' && centreDiamonds) {
      for (let r=0;r<rows;r++) for (let c=0;c<cols;c++) {
        const cx=ix+(c+0.5)*cw, cy=iy+(r+0.5)*ch, rw=cw*0.16, rh=ch*0.16;
        const shape=new THREE.Shape();
        shape.moveTo(0,rh); shape.lineTo(rw,0); shape.lineTo(0,-rh); shape.lineTo(-rw,0); shape.closePath();
        extrudeShape(ctx, mat, shape, cx, cy, z+depth*0.2, depth*0.6, 'JaaliCentreDiamond');
      }
    }
    return;
  }
  if (pattern === 'vbars') {
    const n = Math.max(4, Math.round(iw / 0.42));
    for (let i = 0; i < n; i++) box(ctx, mat, ix + ((i + 0.5) * iw) / n - 0.045, iy, z + depth * 0.25, 0.09, ih, depth * 0.55, { name: 'JaaliVerticalBar' });
    box(ctx, mat, ix, iy + ih / 2 - 0.04, z + depth * 0.2, iw, 0.08, depth * 0.4, { cast: false, name: 'JaaliMidRail' });
    return;
  }
  if (pattern === 'leaf') {
    const cols=Math.max(1,Math.min(8,Math.round(iw/1.08))), rows=Math.max(2,Math.min(16,Math.round(ih/1.08)));
    const cw=iw/cols, ch=ih/rows;
    for (let c=0;c<cols;c++) box(ctx, mat, ix+(c+0.5)*cw-0.035, iy, z+depth*0.3, 0.07, ih, depth*0.45, {name:'LeafJaaliStem'});
    for (let r=0;r<rows;r++) for (let c=0;c<cols;c++) {
      const mx=ix+(c+0.5)*cw, base=iy+r*ch+ch*0.14, tip=iy+r*ch+ch*0.84, reach=cw*0.48;
      for (const dir of [-1,1]) {
        const shape=new THREE.Shape();
        shape.moveTo(0,0);
        shape.quadraticCurveTo(dir*reach*0.86,(tip-base)*0.34,dir*reach,tip-base);
        shape.quadraticCurveTo(dir*reach*0.16,(tip-base)*0.86,0,0);
        extrudeShape(ctx, mat, shape, mx, base, z+depth*0.25, depth*0.5, 'LeafJaaliLeaf');
      }
    }
    return;
  }
  // brick / sandstone / perforated: extruded slab with REAL holes.
  const shape=new THREE.Shape();
  shape.moveTo(0,0); shape.lineTo(iw,0); shape.lineTo(iw,ih); shape.lineTo(0,ih); shape.closePath();
  if (pattern === 'perforated') {
    const step=0.5, rad=0.09;
    let rowI=0;
    for (let yy=step/2; yy<ih; yy+=step, rowI++) for (let xx=step/2 + (rowI%2)*step/2; xx<iw; xx+=step) {
      const hole=new THREE.Path(); hole.absarc(xx,yy,rad,0,Math.PI*2,true); shape.holes.push(hole);
    }
  } else {
    const cols=pattern==='sandstone'?Math.max(1,Math.min(6,Math.round(iw/1.5))):pattern==='breeze'?Math.max(2,Math.min(10,Math.round(iw/0.75))):Math.max(2,Math.min(8,Math.round(iw/1))), rows=pattern==='sandstone'?Math.max(2,Math.min(10,Math.round(ih/2))):pattern==='breeze'?Math.max(2,Math.min(10,Math.round(ih/0.75))):Math.max(3,Math.min(14,Math.round(ih/1)));
    const cw=iw/cols, ch=ih/rows;
    for (let r=0;r<rows;r++) for (let c=0;c<cols;c++) {
      const cx=(c+0.5)*cw, cy=(r+0.5)*ch, rx=cw*0.33, ry=ch*0.33;
      const hole=new THREE.Path();
      hole.moveTo(cx,cy+ry); hole.lineTo(cx+rx,cy); hole.lineTo(cx,cy-ry); hole.lineTo(cx-rx,cy); hole.closePath();
      shape.holes.push(hole);
    }
    if (pattern==='brick') {
      for (let r=1;r<rows;r++) box(ctx, flatMat(ctx,'#F1E5D8',0.9), ix, iy+r*ch-0.02, z+depth, iw, 0.04, 0.03, {cast:false,name:'BrickMortarCourse'});
    }
  }
  extrudeShape(ctx, mat, shape, ix, iy, z, depth, pattern==='perforated'?'PerforatedSheetRealHoles':'JaaliPerforatedSlab');
}

/** Real angled louver blades with open gaps between (no textured sheet). */
function louverPanel(ctx:BuildCtx,x0:number,y0:number,z:number,w:number,h:number,color:string,depth=0.24):void{
  const mat=flatMat(ctx,color,0.6,0.35), frame=flatMat(ctx,shadeHex(color,0.78),0.55,0.4);
  box(ctx,frame,x0,y0+h-0.12,z,w,0.12,depth,{name:'LouverFrame'});
  box(ctx,frame,x0,y0,z,w,0.12,depth,{name:'LouverFrame'});
  box(ctx,frame,x0,y0,z,0.12,h,depth,{name:'LouverFrame'});
  box(ctx,frame,x0+w-0.12,y0,z,0.12,h,depth,{name:'LouverFrame'});
  const n=Math.max(3,Math.min(28,Math.round(h/0.42)));
  for(let i=0;i<n;i++){const sy=y0+((i+0.5)*h)/n;const blade=box(ctx,mat,x0+0.12,sy-0.035,z+depth*0.2,w-0.24,0.07,Math.max(0.22,depth),{cast:false,name:'LouverBladeReal'});blade.rotation.x=-0.62;}
}

/** Opening rects (feet) of later-drawn window/door/jaali elements that
 *  overlap this panel on the same side — these cut through the panel. */
function panelOpeningRects(ctx: BuildCtx, el: FacadeElement): OpeningRect[] {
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

/**
 * Analytic piers / lintel / sill segmentation: a panel slab with real
 * rectangular holes where windows/doors/jaali overlap it (Stage 6).
 * Same strip algorithm as the wall skin; no CSG. With no overlaps it is
 * exactly the single box it replaces.
 */
function panelSlab(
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
        box(ctx, material, fx0, ya, z0, fx1 - fx0, yb - ya, depth, { name });
      }
    };
    for (const [rx0, rx1] of covered) {
      fill(cx, rx0);
      cx = Math.max(cx, rx1);
    }
    fill(cx, x0 + w);
  }
}

/** Subtract hole intervals from [a,b] — for joint/slat lines that must
 *  not cross a cut opening. Returns surviving [start,end] segments. */
function subtractIntervals(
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

/**
 * Cladding & panels: raised panel with the kind's own texture/geometry —
 * strips, grooves, jaali screens and slotted accents are built as their
 * 2D selves, not flat slabs. Panel back sits 0.03 ft proud of the wall
 * face so no visible faces are coplanar (no z-fighting).
 */
function buildCladding(ctx: BuildCtx, el: FacadeElement): void {
  const D = faceZFor(ctx, el); // setback-aware wall plane
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const k = el.kind;
  const depth = elementDepthFt(el);
  const color = customColor(el, DEFAULT_WALL_COLOR);
  const z0 = D + 0.03;

  if (k === 'slim-strip') {
    panelSlab(ctx, flatMat(ctx, color, 0.6), el, x0, y0, z0, w, h, Math.max(depth, 0.22), 'SlimStrip');
    box(ctx, flatMat(ctx, shadeHex(color, 0.72), 0.65), x0 + w - 0.09, y0, z0 + Math.max(depth, 0.22), 0.09, h, 0.05, {
      cast: false,
      name: 'StripEdge',
    });
    return;
  }
  if (k === 'parallel-strips') {
    // Three 6" strips across 3 ft with two 9" gaps (2D rule, scaled).
    const stripW = w * (6 / 36);
    const gapW = w * (9 / 36);
    for (let i = 0; i < 3; i++) {
      panelSlab(ctx, flatMat(ctx, color, 0.6), el, x0 + i * (stripW + gapW), y0, z0, stripW, h, Math.max(depth, 0.24), 'ParallelStrip');
    }
    return;
  }
  if (k === 'horizontal-groove' || k === 'thin-lines') {
    // Recessed groove line(s) across a plaster field.
    panelSlab(ctx, texturedMat(ctx, 'plaster', color, w, h, 0.9), el, x0, y0, z0, w, h, depth, 'GrooveField');
    const groove = flatMat(ctx, shadeHex(color, 0.45), 0.9);
    const lines = k === 'thin-lines' ? 3 : Math.max(4, Math.round(h / 1.05));
    const grooveHoles = panelOpeningRects(ctx, el);
    for (let i = 0; i < lines; i++) {
      const gy = y0 + (h * (i + 1)) / (lines + 1);
      const holes = grooveHoles
        .filter((r) => gy > r.y0 - 0.04 && gy < r.y1)
        .map((r) => [r.x0, r.x1] as const);
      for (const [sx0, sx1] of subtractIntervals(x0 + 0.06, x0 + w - 0.06, holes)) {
        box(ctx, groove, sx0, gy, z0 + depth, sx1 - sx0, 0.07, 0.04, {
          cast: false,
          name: 'GrooveLine',
        });
      }
    }
    return;
  }
  if (k === 'slotted-accent-strip') {
    // Real square cutouts through an extruded strip, no dark fake slots.
    const shape=new THREE.Shape(); shape.moveTo(0,0);shape.lineTo(w,0);shape.lineTo(w,h);shape.lineTo(0,h);shape.closePath();
    const slot=Math.min(w*0.52,0.85), n=Math.max(2,Math.floor(h/(slot*2.1)));
    for(let i=0;i<n;i++){const sx=(w-slot)/2, sy=((i+0.5)*h)/n-slot/2;const hole=new THREE.Path();hole.moveTo(sx,sy);hole.lineTo(sx+slot,sy);hole.lineTo(sx+slot,sy+slot);hole.lineTo(sx,sy+slot);hole.closePath();shape.holes.push(hole);}
    extrudeShape(ctx, flatMat(ctx,color,0.6), shape, x0,y0,z0,Math.max(depth,0.26),'SlottedStripRealCutouts');
    return;
  }
  if (k === 'decorative-panel') {
    // 2D is a SOLID panel with leaf pattern: solid face + raised leaves in
    // the 2D leaf-stroke colour (not perforated, not texture).
    panelSlab(ctx, flatMat(ctx, color, 0.85), el, x0, y0, z0, w, h, Math.max(depth, 0.2), 'DecorativePanel');
    const leafCol = customColor(el, '#334155') === color ? '#334155' : shadeHex(color, 0.45);
    const cols = Math.max(1, Math.min(6, Math.round(w / 3))), rows = Math.max(2, Math.min(14, Math.round(h / 2.5)));
    const cw = w / cols, ch = h / rows, leafMat = flatMat(ctx, leafCol, 0.8);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const mx = x0 + (c + 0.5) * cw, base = y0 + r * ch + ch * 0.14, tip = y0 + r * ch + ch * 0.84, reach = cw * 0.42;
      box(ctx, leafMat, mx - 0.03, base, z0 + Math.max(depth, 0.2), 0.06, tip - base, 0.05, { cast: false, name: 'DecorativeStem' });
      for (const dir of [-1, 1]) {
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.quadraticCurveTo(dir * reach * 0.86, (tip - base) * 0.34, dir * reach, tip - base);
        shape.quadraticCurveTo(dir * reach * 0.16, (tip - base) * 0.86, 0, 0);
        extrudeShape(ctx, leafMat, shape, mx, base, z0 + Math.max(depth, 0.2), 0.05, 'DecorativeLeaf');
      }
    }
    return;
  }
  if (k==='jaali-screen'||k==='diamond-jaali-panel'||k==='leaf-jaali-screen'||k==='brick-jaali-panel'||k==='sandstone-jaali-panel'||k==='metal-mesh-panel') {
    const pattern = k==='leaf-jaali-screen'?'leaf':k==='brick-jaali-panel'?'brick':k==='sandstone-jaali-panel'?'sandstone':k==='metal-mesh-panel'?'mesh':k==='diamond-jaali-panel'?'diamond-panel':'vbars';
    const lattice = k==='diamond-jaali-panel' ? customColor(el,'#A9764F') : k==='jaali-screen'||k==='leaf-jaali-screen' ? customColor(el,'#F4F6F9') : k==='brick-jaali-panel' ? customColor(el,'#9E3B33') : k==='sandstone-jaali-panel' ? customColor(el,'#C9A479') : customColor(el,'#3A3F47');
    const frame = k==='diamond-jaali-panel' ? (el.accentColor ?? '#6E452B') : lattice;
    // Sit in the real wall opening (computeOpenings) / proud of cladding; gaps open.
    perforatedPanel(ctx,x0,y0,D+0.62,w,h,pattern,lattice,frame,0.3);
    if (k==='metal-mesh-panel') box(ctx, flatMat(ctx,frame,0.5,0.6), x0, y0+h/2-0.07, D+0.3, w,0.14,0.1,{name:'MeshTransom'});
    return;
  }
  if (k === 'horizontal-slat-panel') {
    // Real slats over a dark shadow gap, side frame channels.
    const slatMat = texturedMat(ctx, 'wood', color, w, 0.4, 0.7);
    const slatHoles = panelOpeningRects(ctx, el);
    for (let sy = y0 + 0.24; sy < y0 + h - 0.2; sy += 0.52) {
      const holes = slatHoles
        .filter((r) => sy + 0.3 > r.y0 && sy < r.y1)
        .map((r) => [r.x0, r.x1] as const);
      for (const [sx0, sx1] of subtractIntervals(x0 + 0.14, x0 + w - 0.14, holes)) {
        const slat = box(ctx, slatMat, sx0, sy, z0 + 0.16, sx1 - sx0, 0.3, 0.12, {
          cast: false,
          name: 'Slat',
        });
        slat.rotation.x = -0.35;
      }
    }
    const chan = flatMat(ctx, METAL_COLOR, 0.45, 0.65);
    box(ctx, chan, x0, y0, z0 + 0.08, 0.16, h, 0.3, { name: 'SideChannel' });
    box(ctx, chan, x0 + w - 0.16, y0, z0 + 0.08, 0.16, h, 0.3, { name: 'SideChannel' });
    return;
  }
  // Standard panel: raised slab. Linework matches the 2D drawing EXACTLY
  // (v14.16): same joint count/position as ElementDrawing's formulas, no
  // generic 4-ft joints, bevels, flashing, starter tracks or screws.
  panelSlab(ctx, claddingMatFor(ctx, el), el, x0, y0, z0, w, h, depth, 'CladdingPanel');
  {
    const wIn = el.widthInches, hIn = el.heightInches;
    const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));
    const fz = z0 + depth;
    const dark = flatMat(ctx, shadeHex(color, 0.52), 0.9);
    const jt = 0.045; // joint strip thickness (ft)
    const jointHoles = panelOpeningRects(ctx, el);
    const vJoint = (jx: number, yA = y0, yB = y0 + h, mat: THREE.Material = dark) => {
      const holes = jointHoles
        .filter((r) => jx > r.x0 - jt && jx < r.x1 + jt)
        .map((r) => [r.y0, r.y1] as const);
      for (const [sy0, sy1] of subtractIntervals(yA, yB, holes)) {
        box(ctx, mat, jx - jt / 2, sy0, fz, jt, sy1 - sy0, 0.03, { cast: false, name: 'PanelLineV' });
      }
    };
    const hJoint = (jy: number, xA = x0, xB = x0 + w, mat: THREE.Material = dark) => {
      const holes = jointHoles
        .filter((r) => jy > r.y0 - jt && jy < r.y1 + jt)
        .map((r) => [r.x0, r.x1] as const);
      for (const [sx0, sx1] of subtractIntervals(xA, xB, holes)) {
        box(ctx, mat, sx0, jy - jt / 2, fz, sx1 - sx0, jt, 0.03, { cast: false, name: 'PanelLineH' });
      }
    };
    const grid = (cols: number, rows: number, mat: THREE.Material = dark) => {
      for (let c = 1; c < cols; c++) vJoint(x0 + (w * c) / cols, y0, y0 + h, mat);
      for (let r = 1; r < rows; r++) hJoint(y0 + (h * r) / rows, x0, x0 + w, mat);
    };
    if (k === 'cladding-panel' && h <= 3.6 && w >= 12) {
      // Parapet band: panel mouldings like the reference render.
      const mould = flatMat(ctx, shadeHex(color, 0.8), 0.85);
      const bays = Math.max(3, Math.round(w / 4.6));
      for (let i = 0; i < bays; i++) {
        const bx = x0 + (w * i) / bays + 0.45, bw = w / bays - 0.9;
        const by = y0 + h * 0.2, bh = h * 0.6;
        box(ctx, mould, bx, by + bh, fz, bw, 0.08, 0.05, { cast: false, name: 'ParapetMoulding' });
        box(ctx, mould, bx, by, fz, bw, 0.08, 0.05, { cast: false, name: 'ParapetMoulding' });
        box(ctx, mould, bx, by, fz, 0.08, bh, 0.05, { cast: false, name: 'ParapetMoulding' });
        box(ctx, mould, bx + bw - 0.08, by, fz, 0.08, bh, 0.05, { cast: false, name: 'ParapetMoulding' });
      }
    } else if (k === 'cladding-panel') {
      // 2D: perimeter border + inner field + horizontal joints only.
      const bt = Math.min(w * 0.12, h * 0.09, 0.375);
      panelSlab(ctx, flatMat(ctx, shadeHex(color, 0.97), 0.85), el, x0 + bt, y0 + bt, fz, w - bt * 2, h - bt * 2, 0.025, 'CladdingInnerField');
      const joints = clampN(hIn / 28, 2, 5);
      const line = flatMat(ctx, shadeHex(color, 1.5), 0.85);
      for (let i = 1; i <= joints; i++) {
        const jy = y0 + bt + ((h - bt * 2) * i) / (joints + 1);
        box(ctx, line, x0 + bt, jy - 0.02, fz + 0.025, w - bt * 2, 0.04, 0.02, { cast: false, name: 'PanelLineH' });
      }
      // 2D corner mitres
      const mitre = flatMat(ctx, shadeHex(color, 0.7), 0.85);
      barBetween(ctx, mitre, x0, y0, x0 + bt, y0 + bt, fz, 0.035, 0.02, 'PanelMitre');
      barBetween(ctx, mitre, x0 + w, y0, x0 + w - bt, y0 + bt, fz, 0.035, 0.02, 'PanelMitre');
      barBetween(ctx, mitre, x0, y0 + h, x0 + bt, y0 + h - bt, fz, 0.035, 0.02, 'PanelMitre');
      barBetween(ctx, mitre, x0 + w, y0 + h, x0 + w - bt, y0 + h - bt, fz, 0.035, 0.02, 'PanelMitre');
    } else if (k === 'acp-panel') grid(clampN(wIn / 34, 2, 6), clampN(hIn / 28, 3, 10));
    else if (k === 'cement-texture-panel') grid(clampN(wIn / 36, 2, 6), clampN(hIn / 38, 2, 8));
    else if (k === 'tile-cladding-panel') grid(clampN(wIn / 18, 2, 10), clampN(hIn / 12, 3, 20));
    else if (k === 'terracotta-panel') grid(clampN(wIn / 28, 2, 6), clampN(hIn / 11, 4, 20));
    else if (k === 'marble-panel' || k === 'granite-panel') grid(clampN(wIn / 36, 2, 4), clampN(hIn / 38, 2, 5));
    else if (k === 'kota-stone-panel') grid(clampN(wIn / 24, 2, 5), clampN(hIn / 24, 3, 8));
    else if (k === 'laminate-panel') grid(clampN(wIn / 22, 2, 6), clampN(hIn / 48, 2, 4));
    else if (k === 'concrete-board-panel') grid(clampN(wIn / 34, 2, 4), clampN(hIn / 32, 3, 6));
    else if (k === 'travertine-stone-panel') grid(clampN(wIn / 28, 2, 8), clampN(hIn / 16, 2, 18));
    else if (k === 'sandstone-panel') {
      const courses = clampN(hIn / 14, 5, 12);
      const cols = clampN(wIn / 24, 2, 8);
      for (let r = 1; r < courses; r++) hJoint(y0 + (h * r) / courses);
      for (let r = 0; r < courses; r++) {
        const off = r % 2 === 0 ? 0 : 0.5;
        for (let c = 1; c < cols; c++) {
          const jx = x0 + (w * (c + off)) / cols;
          if (jx < x0 + w - 0.05) vJoint(jx, y0 + (h * r) / courses, y0 + (h * (r + 1)) / courses);
        }
      }
    } else if (k === 'fluted-stone-panel' || k === 'wpc-wood-panel' || k === 'vertical-groove-panel') {
      const pitchIn = k === 'vertical-groove-panel' ? 7.5 : k === 'wpc-wood-panel' ? 3.8 : 3.6;
      const ribs = clampN(wIn / pitchIn, 3, 44);
      for (let c = 1; c < ribs; c++) vJoint(x0 + (w * c) / ribs);
      if (k === 'fluted-stone-panel') {
        const courses = clampN(hIn / 40, 2, 5);
        for (let r = 1; r < courses; r++) hJoint(y0 + (h * r) / courses);
      }
    } else if (k === 'wood-plank-cladding') {
      for (let c = 1; c < 5; c++) vJoint(x0 + (w * c) / 5);
    } else if (k === 'hpl-wood-plank-wall') {
      const planks = clampN(hIn / 8.5, 3, 28);
      for (let r = 1; r < planks; r++) hJoint(y0 + (h * r) / planks);
    } else if (k === 'shingle-panel') {
      const rows = clampN(hIn / 9, 8, 20);
      const cols = clampN(wIn / 12, 3, 8);
      for (let r = 1; r < rows; r++) hJoint(y0 + (h * r) / rows);
      for (let r = 0; r < rows; r++) {
        const off = r % 2 === 0 ? 0 : 0.5;
        for (let c = 1; c < cols; c++) {
          const jx = x0 + (w * (c + off)) / cols;
          if (jx < x0 + w - 0.05) vJoint(jx, y0 + (h * r) / rows, y0 + (h * (r + 1)) / rows);
        }
      }
    }
    // stacked/rubble/brick: pattern texture only (2D pattern, no grid lines).
  }
}

/**
 * Stage 5: curtains + interior behind glass, in true 3D layers between
 * the interior back wall (backZ) and the glass plane (glassZ): back wall,
 * picture, pendant, sofa, sheer folds, gathered drapes, rod + finials.
 */
function buildCurtainLayers3D(
  ctx: BuildCtx,
  x0: number,
  y0: number,
  w: number,
  h: number,
  backZ: number,
  glassZ: number,
  style: CurtainStyle,
  drapeColor: string
): void {
  const span = Math.max(0.08, glassZ - backZ);
  const zAt = (f: number) => backZ + span * f;
  const closed = style === 'drapes';
  const open = style === 'open-drapes';
  const showSheer = style === 'sheer' || style === 'sheer-drapes';
  const showDrapes = style !== 'sheer';
  const wall = flatMat(ctx, '#E8DCC8', 0.95);
  const accent = flatMat(ctx, '#7A5A3E', 0.9);
  // Interior back wall + side shading
  box(ctx, wall, x0, y0, zAt(0), w, h, 0.03, { cast: false, name: 'InteriorBackWall' });
  box(ctx, flatMat(ctx, '#B49B78', 0.95), x0, y0, zAt(0.06), w * 0.14, h, 0.03, { cast: false, name: 'InteriorSideShade' });
  box(ctx, flatMat(ctx, '#A68B66', 0.95), x0 + w * 0.86, y0, zAt(0.06), w * 0.14, h, 0.03, { cast: false, name: 'InteriorSideShade' });
  if (!closed && w > 2.2 && h > 2.2) {
    // Picture frame + art
    box(ctx, accent, x0 + w * 0.38, y0 + h * 0.54, zAt(0.14), w * 0.24, h * 0.26, 0.04, { cast: false, name: 'InteriorPictureFrame' });
    box(ctx, flatMat(ctx, '#F2EBDD', 0.9), x0 + w * 0.4, y0 + h * 0.56, zAt(0.2), w * 0.2, h * 0.22, 0.03, { cast: false, name: 'InteriorPictureArt' });
    // Pendant light: stem, shade, warm bulb
    cylinder(ctx, accent, x0 + w / 2, y0 + h * 0.87, zAt(0.3), 0.02, 0.02, h * 0.13, 8, { cast: false, name: 'PendantStem' });
    cylinder(ctx, accent, x0 + w / 2, y0 + h * 0.8, zAt(0.3), 0.05, Math.min(0.34, w * 0.07), h * 0.07, 16, { cast: false, name: 'PendantShade' });
    sphere(ctx, glowMat(ctx), x0 + w / 2, y0 + h * 0.78, zAt(0.3), Math.min(0.11, w * 0.03), 'PendantBulb');
    // Sofa back + cushions
    const sofa = flatMat(ctx, '#8A6A4E', 0.98);
    box(ctx, sofa, x0 + w * 0.27, y0, zAt(0.18), w * 0.46, h * 0.24, 0.1, { cast: false, name: 'InteriorSofaBack' });
    box(ctx, flatMat(ctx, '#9C7C5C', 0.98), x0 + w * 0.3, y0 + h * 0.05, zAt(0.3), w * 0.18, h * 0.16, 0.06, { cast: false, name: 'InteriorSofaCushion' });
    box(ctx, flatMat(ctx, '#9C7C5C', 0.98), x0 + w * 0.52, y0 + h * 0.05, zAt(0.3), w * 0.18, h * 0.16, 0.06, { cast: false, name: 'InteriorSofaCushion' });
  }
  // Sheer folds: alternating warm-white strips with a gentle z wave
  if (showSheer) {
    const folds = Math.max(6, Math.round(w / 0.34));
    for (let i = 0; i < folds; i++) {
      box(
        ctx,
        flatMat(ctx, i % 2 ? '#E9E2D4' : '#F7F2E7', 0.95),
        x0 + 0.06 + ((w - 0.12) * i) / folds,
        y0 + 0.05,
        zAt(0.55) + (i % 2 ? 0.015 : -0.015),
        ((w - 0.12) / folds) * 0.9,
        h - 0.16,
        0.03,
        { cast: false, name: 'SheerCurtain' }
      );
    }
  }
  // Gathered side drapes: fold columns, pinched at the tieback
  if (showDrapes) {
    const drapeW = closed ? w * 0.52 : open ? Math.min(w * 0.17, 1.1) : Math.min(w * 0.23, 1.45);
    const drape = flatMat(ctx, drapeColor, 0.98);
    const drapeDark = flatMat(ctx, shadeHex(drapeColor, 0.72), 0.98);
    for (const side of [0, 1] as const) {
      const dx = side === 0 ? x0 : x0 + w - drapeW;
      const cols = 5;
      for (let i = 0; i < cols; i++) {
        const fx = dx + (drapeW * i) / cols;
        // Upper fall + lower flare, narrower waist at tieback height
        box(ctx, i % 2 ? drapeDark : drape, fx, y0 + h * 0.38, zAt(0.72) + (i % 2 ? 0.02 : 0), (drapeW / cols) * 0.92, h * 0.58, 0.05, { cast: false, name: 'SideDrape' });
        box(ctx, i % 2 ? drape : drapeDark, fx + drapeW * 0.04, y0 + 0.03, zAt(0.72), (drapeW / cols) * 0.92, h * 0.36, 0.05, { cast: false, name: 'SideDrapeFlare' });
      }
      if (!closed) {
        const tie = new THREE.Mesh(
          new THREE.TorusGeometry(Math.min(0.3, drapeW * 0.34), 0.035, 8, 20),
          drapeDark
        );
        tie.position.set(dx + drapeW / 2, y0 + h * 0.38, zAt(0.8));
        tie.rotation.y = Math.PI / 2;
        tie.name = 'DrapeTieback';
        addObj(ctx, tie);
      }
    }
  }
  // Curtain rod + finials + rings
  const rodMat = flatMat(ctx, '#5C5245', 0.45, 0.6);
  const rod = cylinder(ctx, rodMat, x0 + w / 2, y0 + h - 0.14, zAt(0.86), 0.035, 0.035, w + 0.24, 12, { cast: false, name: 'CurtainRod' });
  rod.rotation.z = Math.PI / 2;
  sphere(ctx, rodMat, x0 - 0.14, y0 + h - 0.14, zAt(0.86), 0.07, 'CurtainFinial');
  sphere(ctx, rodMat, x0 + w + 0.14, y0 + h - 0.14, zAt(0.86), 0.07, 'CurtainFinial');
  const rings = Math.max(4, Math.min(12, Math.round(w / 0.7)));
  for (let i = 0; i < rings; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 6, 14), rodMat);
    ring.position.set(x0 + ((i + 0.5) / rings) * w, y0 + h - 0.14, zAt(0.86));
    ring.name = 'CurtainRing';
    addObj(ctx, ring);
  }
}

/**
 * Curtain-interior element: dropped over a window it sits BEHIND that
 * window's glass; dropped on a plain wall it surface-mounts with its own
 * glass pane + slim frame so it still reads as a curtained opening.
 */
function buildCurtainInterior(ctx: BuildCtx, el: FacadeElement): void {
  const F = faceZFor(ctx, el);
  const D = ctx.depth;
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const style = el.curtainStyle ?? 'sheer-drapes';
  const drapeColor = customColor(el, '#C9A27E');
  const overlapsGlazing = (ctx.elements ?? []).some((o) => {
    if (o.id === el.id) return false;
    const cat = ELEMENT_CATEGORY_BY_KIND[o.kind];
    if (cat !== 'windows' && o.kind !== 'balcony-glass-slider' && o.kind !== 'french-door') return false;
    const ox = Math.min(el.xInches + el.widthInches, o.xInches + o.widthInches) - Math.max(el.xInches, o.xInches);
    const oy = Math.min(el.yInches + el.heightInches, o.yInches + o.heightInches) - Math.max(el.yInches, o.yInches);
    return ox > el.widthInches * 0.4 && oy > el.heightInches * 0.4;
  });
  if (overlapsGlazing) {
    // Stage 6: the overlapped window cuts a real opening (even through
    // cladding), so curtains sit inside the room behind its glass.
    const glassZ = D - 0.58;
    if (fenestraOn(ctx)) {
      // Stage 10: one interior-mapping pane owns room + curtains + glass.
      addFenestra(ctx, el, x0, y0, glassZ, w, h, style, drapeColor);
      return;
    }
    const backZ = D - 0.76;
    buildCurtainLayers3D(ctx, x0, y0, w, h, backZ, glassZ, style, drapeColor);
    return;
  }
  if (fenestraOn(ctx)) {
    addFenestra(ctx, el, x0 + 0.05, y0 + 0.05, F + 0.3, w - 0.1, h - 0.1, style, drapeColor);
  } else {
    buildCurtainLayers3D(ctx, x0, y0, w, h, F + 0.03, F + 0.3, style, drapeColor);
    box(ctx, glassMat(ctx), x0 + 0.05, y0 + 0.05, F + 0.3, w - 0.1, h - 0.1, 0.05, { cast: false, name: 'CurtainGlass' });
  }
  const frame = flatMat(ctx, FRAME_COLOR, 0.55);
  box(ctx, frame, x0 - 0.04, y0 + h - 0.16, F + 0.24, w + 0.08, 0.2, 0.22, { name: 'CurtainFrame' });
  box(ctx, frame, x0 - 0.04, y0 - 0.04, F + 0.24, w + 0.08, 0.2, 0.22, { name: 'CurtainFrame' });
  box(ctx, frame, x0 - 0.04, y0, F + 0.24, 0.2, h, 0.22, { name: 'CurtainFrame' });
  box(ctx, frame, x0 + w - 0.16, y0, F + 0.24, 0.2, h, 0.22, { name: 'CurtainFrame' });
  box(ctx, flatMat(ctx, STONE_SILL_COLOR, 0.7), x0 - 0.16, y0 - 0.16, F, w + 0.32, 0.18, 0.5, { name: 'CurtainSill' });
}

/**
 * Deep-reveal window: glass set back revealDepthInches from the wall face
 * with true soffit / jamb / sill reveal geometry and curtains behind the
 * glass. On cladding the reveal surround projects from the panel face.
 */
function buildDeepRevealWindow(ctx: BuildCtx, el: FacadeElement): void {
  const F = faceZFor(ctx, el);
  const D = ctx.depth;
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const revealFt = clampRevealDepthInches(el.revealDepthInches ?? 9) * IN;
  const holed = isHoled(ctx, el);
  const glassZ = holed ? D - Math.min(revealFt, 0.72) : F + 0.14;
  const frontZ = holed ? F : F + Math.min(revealFt, 1.05);
  const inset = Math.max(0.18, Math.min(w * 0.2, h * 0.18, revealFt * 0.55));
  const ix = x0 + inset;
  const iy = y0 + inset * 0.85;
  const iw = Math.max(0.4, w - inset * 2);
  const ih = Math.max(0.4, h - inset * 1.7);
  const jambDepth = Math.max(0.12, frontZ - glassZ);
  const soffit = flatMat(ctx, '#6B5B47', 0.95);
  const jambL = flatMat(ctx, '#A08B6E', 0.95);
  const jambR = flatMat(ctx, '#EFE6D4', 0.9);
  const sillReveal = flatMat(ctx, '#D8CDB8', 0.9);
  // Reveal jambs spanning wall face -> glass plane
  box(ctx, soffit, x0, iy + ih, glassZ, w, Math.max(0.1, y0 + h - (iy + ih)), jambDepth, { name: 'RevealSoffit' });
  box(ctx, jambL, x0, y0, glassZ, inset, h, jambDepth, { name: 'RevealJambLeft' });
  box(ctx, jambR, x0 + w - inset, y0, glassZ, inset, h, jambDepth, { name: 'RevealJambRight' });
  box(ctx, sillReveal, x0, y0, glassZ, w, Math.max(0.1, iy - y0), jambDepth, { name: 'RevealSill' });
  if (!holed || F > D) {
    // Surround face frame on the cladding panel
    const surround = flatMat(ctx, '#F4EFE4', 0.85);
    box(ctx, surround, x0 - 0.06, y0 + h - 0.14, frontZ - 0.1, w + 0.12, 0.2, 0.14, { name: 'RevealSurround' });
    box(ctx, surround, x0 - 0.06, y0 - 0.06, frontZ - 0.1, w + 0.12, 0.2, 0.14, { name: 'RevealSurround' });
    box(ctx, surround, x0 - 0.06, y0, frontZ - 0.1, 0.2, h, 0.14, { name: 'RevealSurround' });
    box(ctx, surround, x0 + w - 0.14, y0, frontZ - 0.1, 0.2, h, 0.14, { name: 'RevealSurround' });
  }
  // Curtains + interior behind the glass, then glass, frame, mullions.
  // Stage 10: one fenestra pane at the glass plane (parallax hero,
  // clean ortho); QA-off keeps the Stage 5 curtain layers + glass box.
  if (fenestraOn(ctx)) {
    addFenestra(ctx, el, ix + 0.06, iy + 0.06, glassZ + 0.02, iw - 0.12, ih - 0.12,
      el.curtainStyle ?? 'sheer-drapes');
  } else {
    const backZ = holed ? Math.max(D - 0.76, glassZ - 0.3) : F + 0.03;
    buildCurtainLayers3D(
      ctx, ix + 0.08, iy + 0.06, iw - 0.16, ih - 0.12,
      backZ, glassZ, el.curtainStyle ?? 'sheer-drapes',
      el.secondaryColor ?? '#C9A27E'
    );
    box(ctx, glassMat(ctx), ix + 0.06, iy + 0.06, glassZ, iw - 0.12, ih - 0.12, 0.05, { cast: false, name: 'DeepRevealGlass' });
  }
  const frame = flatMat(ctx, customColor(el, FRAME_COLOR), 0.55);
  const fw = 0.2;
  box(ctx, frame, ix - 0.04, iy + ih - fw, glassZ + 0.02, iw + 0.08, fw + 0.04, 0.18, { name: 'DeepRevealFrame' });
  box(ctx, frame, ix - 0.04, iy - 0.04, glassZ + 0.02, iw + 0.08, fw + 0.04, 0.18, { name: 'DeepRevealFrame' });
  box(ctx, frame, ix - 0.04, iy, glassZ + 0.02, fw, ih, 0.18, { name: 'DeepRevealFrame' });
  box(ctx, frame, ix + iw - fw + 0.04, iy, glassZ + 0.02, fw, ih, 0.18, { name: 'DeepRevealFrame' });
  const divisions = Math.max(1, Math.min(6, el.divisions ?? 2));
  for (let i = 1; i < divisions; i++) {
    box(ctx, frame, ix + (iw * i) / divisions - 0.06, iy + 0.06, glassZ + 0.04, 0.12, ih - 0.12, 0.1, { cast: false, name: 'DeepRevealMullion' });
  }
  // Projecting sill at the wall face with drip groove
  box(ctx, flatMat(ctx, STONE_SILL_COLOR, 0.7), x0 - 0.18, y0 - 0.18, frontZ - 0.34, w + 0.36, 0.2, 0.62, { name: 'DeepRevealSill' });
  box(ctx, flatMat(ctx, '#8A94A3', 0.85), x0 - 0.1, y0 - 0.24, frontZ + 0.2, w + 0.2, 0.05, 0.04, { cast: false, name: 'SillDripGroove' });
}

/**
 * True 3D inward recess box matching 2D recessDepthInches: shaded jamb
 * returns, soffit ceiling (+ LEDs on deep bays), sill/floor return.
 * Returns back plane Z where glazing/frames sit.
 */
function buildRecessTunnel3D(
  ctx: BuildCtx,
  el: FacadeElement,
  frontZ: number,
  x0: number,
  y0: number,
  w: number,
  h: number
): number {
  const rawDepthIn = supportsRecessKind(el.kind)
    ? clampRecessDepthInches(el.recessDepthInches ?? getDefaultRecessDepthInches(el.kind))
    : 7;
  const depthFt = Math.min(Math.max(0.45, rawDepthIn * IN), Math.max(0.6, frontZ - 1.0));
  const backZ = frontZ - depthFt;
  const wallCol = floorColorAt(ctx, y0 + h * 0.5);
  const jambMat = flatMat(ctx, shadeHex(wallCol === '#FFFFFF' ? '#EFEAE0' : wallCol, 0.88), 0.9);
  const isDeepBay = depthFt >= 1.35;
  const soffitMat = isDeepBay
    ? texturedMat(ctx, 'wood', '#8B5E38', w, depthFt, 0.68)
    : flatMat(ctx, shadeHex(wallCol === '#FFFFFF' ? '#EFEAE0' : wallCol, 0.82), 0.92);
  const floorMat = flatMat(ctx, isDeepBay ? '#C9BFA9' : STONE_SILL_COLOR, 0.78);
  const linerT = 0.14;
  box(ctx, soffitMat, x0, y0 + h - linerT, backZ, w, linerT, depthFt, { name: 'RecessSoffit' });
  box(ctx, jambMat, x0, y0, backZ, linerT, h, depthFt, { name: 'RecessJambL' });
  box(ctx, jambMat, x0 + w - linerT, y0, backZ, linerT, h, depthFt, { name: 'RecessJambR' });
  box(ctx, floorMat, x0, y0, backZ, w, linerT, depthFt, { name: 'RecessFloor' });
  if (isDeepBay && w >= 3.5) {
    const ledCount = Math.max(2, Math.min(4, Math.round(w / 4.5)));
    for (let i = 0; i < ledCount; i++) {
      const lx = x0 + ((i + 0.5) * w) / ledCount;
      cylinder(ctx, glowMat(ctx), lx, y0 + h - linerT - 0.04, backZ + depthFt * 0.52, 0.14, 0.14, 0.04, 12, {
        cast: false,
        name: 'RecessSoffitLed',
      });
    }
  }
  return backZ;
}

function buildWindow(ctx: BuildCtx, el: FacadeElement): void {
  const F = faceZFor(ctx, el); // front face of the local surface
  const D = ctx.depth;
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const glass = glassMat(ctx);
  const frame = flatMat(ctx, FRAME_COLOR, 0.36, 0.65); // powder-coated aluminium
  const mullion = flatMat(ctx, MULLION_COLOR, 0.38, 0.6);
  const sillMat = flatMat(ctx, STONE_SILL_COLOR, 0.7);
  const revealMat = flatMat(ctx, '#D9CFBB', 0.95); // v17.21 pale interior reveal, not dark slate

  // Louver vents (toilet vent / ventilator): light frame + pale inner +
  // angled slats — NO glass pane and NO cross mullion (2D has neither).
  if (
    el.kind === 'toilet-vent' ||
    el.kind === 'louvered-ventilator'
  ) {
    const Zv = F;
    const fwv = Math.min(0.22, w * 0.14);
    box(ctx, frame, x0, y0 + h - fwv, Zv, w, fwv, 0.16, { name: 'Frame' });
    box(ctx, frame, x0, y0, Zv, w, fwv, 0.16, { name: 'Frame' });
    box(ctx, frame, x0, y0, Zv, fwv, h, 0.16, { name: 'Frame' });
    box(ctx, frame, x0 + w - fwv, y0, Zv, fwv, h, 0.16, { name: 'Frame' });
    const slatMat = flatMat(ctx, '#6B7280', 0.55, 0.35);
    const nSlats = Math.max(3, Math.min(8, Math.round(h / 0.42)));
    for (let i = 0; i < nSlats; i++) {
      const sy = y0 + ((i + 0.5) * h) / nSlats;
      const slat = box(ctx, slatMat, x0 + fwv, sy - 0.035, Zv + 0.02, w - fwv * 2, 0.07, 0.3, { cast: false, name: 'LouverSlat' });
      slat.rotation.x = -0.65; // angled louvre blade
    }
    // Insect mesh behind blades + frame fixing screws.
    perforatedPanel(ctx, x0 + fwv, y0 + fwv, Zv - 0.08, w - fwv * 2, h - fwv * 2, 'mesh', '#9AA3AD', '#9AA3AD', 0.08);
    return;
  }

  // Bay / oriel / corner windows: TRUE projecting geometry per kind,
  // linework from the 2D drawing (no invented transoms/flashing/corbels
  // where 2D has none), plain see-through glass, push-pull depth.
  if (
    el.kind === 'box-bay-window' ||
    el.kind === 'square-bay-window' ||
    el.kind === 'oriel-window' ||
    el.kind === 'corner-l-window'
  ) {
    const depth = Math.max(0.4, elementDepthFt(el));
    const body = flatMat(ctx, customColor(el, DEFAULT_WALL_COLOR), 0.8);
    const panes = Math.max(1, Math.min(6, el.divisions ?? (el.kind === 'square-bay-window' || el.kind === 'corner-l-window' ? 2 : 3)));
    const frontGlass = (gx: number, gy: number, gw: number, gh: number, gz: number, withTransom: number | null) => {
      if (fenestraOn(ctx)) {
        addFenestra(ctx, el, gx, gy, gz + 0.03, gw, gh, el.curtainStyle ?? 'sheer-drapes');
      } else {
        box(ctx, glass, gx, gy, gz, gw, gh, 0.06, { cast: false, name: 'BayGlass' });
      }
      for (let i = 1; i < panes; i++) {
        box(ctx, body, gx + (gw * i) / panes - 0.055, gy, gz, 0.11, gh, 0.1, { cast: false, name: 'BayMullion' });
      }
      if (withTransom !== null) {
        box(ctx, body, gx, gy + gh * withTransom - 0.05, gz, gw, 0.1, 0.1, { cast: false, name: 'BayTransom' });
      }
    };
    const angledCheek = (xWall: number, xFront: number, gy: number, gh: number, mat: THREE.Material, name: string) => {
      const len = Math.hypot(xFront - xWall, depth);
      const panel = box(ctx, mat, 0, 0, 0, len, gh, 0.14, { name });
      panel.position.set((xWall + xFront) / 2, gy + gh / 2, F + depth / 2);
      panel.rotation.y = -Math.atan2(depth, xFront - xWall);
      return panel;
    };
    if (el.kind === 'box-bay-window') {
      // 2D: top slab, bottom sill ledge, angled solid cheeks, front panes.
      const slabH = Math.min(h * 0.145, 5.5 * IN);
      const sillH = Math.min(h * 0.1, 4 * IN);
      const cheek = Math.min(w * 0.15, 8 * IN);
      const gy = y0 + sillH;
      const gh = Math.max(0.4, h - slabH - sillH);
      box(ctx, body, x0 - 1.5 * IN, y0 + h - slabH, F, w + 3 * IN, slabH, depth + 0.12, { name: 'BayTopSlab' });
      box(ctx, body, x0 - IN, y0, F, w + 2 * IN, sillH, depth + 0.08, { name: 'BaySillLedge' });
      angledCheek(x0, x0 + cheek, gy, gh, body, 'BayCheekLeft');
      angledCheek(x0 + w, x0 + w - cheek, gy, gh, body, 'BayCheekRight');
      frontGlass(x0 + cheek, gy, w - cheek * 2, gh, F + depth - 0.06, null);
      box(ctx, body, x0 + cheek - 0.07, gy, F + depth - 0.12, 0.14, gh, 0.14, { name: 'BayCornerPost' });
      box(ctx, body, x0 + w - cheek - 0.07, gy, F + depth - 0.12, 0.14, gh, 0.14, { name: 'BayCornerPost' });
      return;
    }
    if (el.kind === 'square-bay-window') {
      // 2D: square plan, 90-degree side-return panes, corner posts,
      // transom at 25% from top, cap + sill slabs.
      const capH = Math.max(4.6 * IN, h * 0.11);
      const sillH = Math.max(4.2 * IN, h * 0.1);
      const gy = y0 + sillH;
      const gh = Math.max(0.4, h - capH - sillH);
      box(ctx, body, x0, y0 + h - capH, F, w, capH, depth + 0.1, { name: 'BayCap' });
      box(ctx, body, x0, y0, F, w, sillH, depth + 0.1, { name: 'BaySill' });
      frontGlass(x0 + 0.14, gy, w - 0.28, gh, F + depth - 0.06, 0.75);
      for (const sx of [x0, x0 + w - 0.06]) {
        box(ctx, glass, sx, gy, F + 0.08, 0.06, gh, depth - 0.08, { cast: false, name: 'BaySideGlass' });
        box(ctx, body, sx - 0.02, gy + gh * 0.75 - 0.05, F + 0.08, 0.1, 0.1, depth - 0.08, { cast: false, name: 'BaySideTransom' });
      }
      box(ctx, body, x0 - 0.04, gy, F + depth - 0.14, 0.18, gh, 0.18, { name: 'BayCornerPost' });
      box(ctx, body, x0 + w - 0.14, gy, F + depth - 0.14, 0.18, gh, 0.18, { name: 'BayCornerPost' });
      return;
    }
    if (el.kind === 'oriel-window') {
      // 2D: hood cornice, glazed body + transom 26% from top, apron band,
      // twin stepped corbels at 20%/80% underneath.
      const hoodH = Math.max(4.6 * IN, h * 0.09);
      const corbelH = Math.max(9.5 * IN, h * 0.21);
      const apronH = Math.max(4.8 * IN, h * 0.1);
      const gy = y0 + corbelH + apronH;
      const gh = Math.max(0.4, h - hoodH - apronH - corbelH);
      box(ctx, body, x0, y0 + h - hoodH, F, w, hoodH, depth + 0.16, { name: 'OrielHood' });
      box(ctx, body, x0, y0 + corbelH, F, w, apronH, depth + 0.08, { name: 'OrielApron' });
      frontGlass(x0 + 0.14, gy, w - 0.28, gh, F + depth - 0.06, 0.74);
      for (const sx of [x0, x0 + w - 0.12]) {
        box(ctx, body, sx, gy, F, 0.12, gh, depth, { name: 'OrielCheek' });
      }
      const corbelW = Math.max(6.8 * IN, w * 0.17);
      for (const fx of [0.2, 0.8]) {
        const cx = x0 + w * fx - corbelW / 2;
        // Stepped corbel: three tiers stepping back to the wall.
        box(ctx, body, cx, y0 + corbelH * 0.66, F, corbelW, corbelH * 0.34, depth, { name: 'OrielCorbel' });
        box(ctx, body, cx + corbelW * 0.14, y0 + corbelH * 0.33, F, corbelW * 0.72, corbelH * 0.33, depth * 0.66, { name: 'OrielCorbel' });
        box(ctx, body, cx + corbelW * 0.3, y0, F, corbelW * 0.4, corbelH * 0.33, depth * 0.34, { name: 'OrielCorbel' });
      }
      return;
    }
    // corner-l-window: front wing + corner post + perpendicular return
    // wing wrapping back along the side wall (true L in plan).
    const postW = Math.min(w * 0.085, 4.5 * IN);
    const returnW = Math.min(w * 0.28, (w - postW) * 0.34);
    const frontW = Math.max(0.5, w - postW - returnW);
    const sillH = Math.min(h * 0.07, 3 * IN);
    const gy = y0 + sillH;
    const gh = Math.max(0.4, h - sillH);
    const retDepth = Math.max(0.6, depth);
    frontGlass(x0 + 0.12, gy + 0.12, frontW - 0.12, gh - 0.24, F - 0.06, null);
    box(ctx, body, x0, y0 + h - 0.14, F - 0.1, frontW + postW, 0.14, 0.2, { name: 'CornerLFrame' });
    box(ctx, body, x0, gy, F - 0.1, frontW + postW, 0.14, 0.2, { name: 'CornerLFrame' });
    box(ctx, body, x0, gy, F - 0.1, 0.14, gh, 0.2, { name: 'CornerLFrame' });
    box(ctx, body, x0 + frontW, gy, F - 0.12, postW, gh, 0.24, { name: 'CornerLPost' });
    // Return wing: glass plane perpendicular, running back from the post.
    box(ctx, glass, x0 + frontW + postW - 0.03, gy + 0.12, F - retDepth, 0.06, gh - 0.24, retDepth, { cast: false, name: 'CornerLReturnGlass' });
    box(ctx, flatMat(ctx, '#EFE6D4', 0.95), x0 + frontW + postW - 0.24, gy + 0.16, F - retDepth + 0.1, 0.04, gh - 0.32, retDepth - 0.2, { cast: false, name: 'ReturnSheerBacking' });
    box(ctx, body, x0 + frontW + postW - 0.07, y0 + h - 0.14, F - retDepth, 0.14, 0.14, retDepth, { name: 'CornerLReturnFrame' });
    box(ctx, body, x0 + frontW + postW - 0.07, gy, F - retDepth, 0.14, 0.14, retDepth, { name: 'CornerLReturnFrame' });
    box(ctx, sillMat, x0 - 0.12, y0, F - 0.06, frontW + postW + 0.24, sillH, 0.34, { name: 'CornerLSill' });
    box(ctx, sillMat, x0 + frontW + postW - 0.17, y0, F - retDepth, 0.34, sillH, retDepth, { name: 'CornerLReturnSill' });
    return;
  }

  // Round window: true circular hole — rect opening in the skin/panel,
  // rectangle-minus-circle spandrel, glass disc recessed in the reveal.
  if (el.kind === 'round-window') {
    const r = Math.min(w, h) / 2;
    if (isHoled(ctx, el)) buildSpandrel(ctx, el, roundSpandrelShape(w, h), 'RoundSpandrel');
    if (fenestraOn(ctx)) {
      const disc = createFenestraMesh(new THREE.CircleGeometry(Math.max(0.2, r - 0.06), 36), {
        widthFt: w, heightFt: h,
        style: el.curtainStyle ?? 'open-interior',
        drapeColor: el.secondaryColor ?? '#C9A27E',
        seed: fenestraSeed(el.id, el.xInches, el.yInches),
      });
      disc.position.set(x0 + w / 2, y0 + h / 2, isHoled(ctx, el) ? D - 0.3 : F + 0.02);
      addObj(ctx, disc);
    } else {
      const geo = new THREE.CylinderGeometry(r, r, 0.24, 28);
      const disc = new THREE.Mesh(geo, glass);
      disc.rotation.x = Math.PI / 2;
      disc.position.set(x0 + w / 2, y0 + h / 2, isHoled(ctx, el) ? D - 0.3 : F + 0.02);
      disc.castShadow = false;
      disc.name = 'GlassDisc';
      addObj(ctx, disc);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.14, 10, 32), frame);
    ring.position.set(x0 + w / 2, y0 + h / 2, F + 0.04);
    ring.castShadow = true;
    ring.name = 'FrameRing';
    addObj(ctx, ring);
    const bead = new THREE.Mesh(new THREE.TorusGeometry(Math.max(0.2, r - 0.16), 0.055, 8, 36), mullion);
    bead.position.set(x0 + w / 2, y0 + h / 2, F + 0.14);
    bead.name = 'GlazingBead';
    addObj(ctx, bead);
    return;
  }

// Ventilator block: precast breeze-block grid with diamond apertures.
  if (el.kind === 'ventilator-block') {
    perforatedPanel(ctx, x0, y0, F + 0.02, w, h, 'breeze', customColor(el, '#E8E0D0'), customColor(el, '#E8E0D0'), 0.3);
    box(ctx, frame, x0 - 0.05, y0 + h - 0.16, F + 0.08, w + 0.1, 0.16, 0.3, { name: 'Frame' });
    box(ctx, frame, x0 - 0.05, y0, F + 0.08, w + 0.1, 0.16, 0.3, { name: 'Frame' });
    return;
  }

  // Arched window (kind or arch style): semicircular head, arch frame ring,
  // transom at the spring line, vertical mullions, sill.
  if (el.kind === 'arched-window' || el.style === 'arch') {
    const Z = F;
    // True shaped hole: spandrel fills the rect corners with wall, glass
    // sits in the arch reveal, interior visible through the pane.
    if (isHoled(ctx, el)) buildSpandrel(ctx, el, archSpandrelShape(w, h), 'ArchSpandrel');
    if (fenestraOn(ctx)) {
      // Arch-shaped fenestra pane: shape geometry, uv normalised 0..1,
      // local xy centred so the room box matches the pane.
      const aw = w - 0.3;
      const ah = h - 0.15;
      const geo = new THREE.ShapeGeometry(archShape(aw, ah), 24);
      geo.translate(-aw / 2, -ah / 2, 0);
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, pos.getX(i) / aw + 0.5, pos.getY(i) / ah + 0.5);
      }
      const pane = createFenestraMesh(geo, {
        widthFt: aw, heightFt: ah,
        style: el.curtainStyle ?? 'sheer-drapes',
        drapeColor: el.secondaryColor ?? '#C9A27E',
        seed: fenestraSeed(el.id, el.xInches, el.yInches),
      });
      pane.position.set(x0 + w / 2, y0 + 0.08 + ah / 2, Math.min(Z, D) - 0.14);
      addObj(ctx, pane);
    } else {
      extrudeShape(ctx, glass, archShape(w - 0.3, h - 0.15), x0 + 0.15, y0 + 0.08, Math.min(Z, D) - 0.2, 0.06, 'ArchGlass');
    }
    extrudeShape(ctx, frame, archRingShape(w + 0.12, h + 0.06, 0.3), x0 - 0.06, y0, Z + 0.04, 0.26, 'ArchFrame');
    const springY = y0 + Math.max(0, h - w / 2);
    box(ctx, mullion, x0 + 0.12, springY, Z - 0.1, w - 0.24, 0.11, 0.08, {
      cast: false,
      name: 'ArchTransom',
    });
    const divisions = el.divisions ?? getDefaultDivisions(el.kind, el.style) ?? 2;
    for (let i = 1; i < divisions; i++) {
      const mx = x0 + (w * i) / divisions;
      box(ctx, mullion, mx - 0.055, y0 + 0.1, Z - 0.1, 0.11, springY - y0 - 0.05, 0.08, {
        cast: false,
        name: 'Mullion',
      });
    }
    // Radial fan muntin in the arch head.
    barBetween(ctx, mullion, x0 + w / 2, springY, x0 + w / 2, y0 + h - 0.2, Z - 0.1, 0.09, 0.07, 'ArchFanMuntin');
    box(ctx, sillMat, x0 - 0.2, y0 - 0.18, Z, w + 0.4, 0.22, 0.5, { name: 'Sill' });
    return;
  }

  // Awning (top-hung, sash tilted out at the bottom) / hopper (bottom-hung,
  // sash tilted in at the top): real tilted sash + stay arms + handle.
  if (el.kind === 'awning-window' || el.kind === 'hopper-window') {
    const awning = el.kind === 'awning-window';
    if (!isHoled(ctx, el)) {
      box(ctx, revealMat, x0, y0, F - 0.3, w, h, 0.08, { cast: false, name: 'Reveal' });
    }
    const fw2 = 0.26;
    box(ctx, frame, x0 - 0.05, y0 + h - fw2, F + 0.02, w + 0.1, fw2, 0.26, { name: 'Frame' });
    box(ctx, frame, x0 - 0.05, y0, F + 0.02, w + 0.1, fw2, 0.26, { name: 'Frame' });
    box(ctx, frame, x0 - 0.05, y0, F + 0.02, fw2, h, 0.26, { name: 'Frame' });
    box(ctx, frame, x0 + w - fw2 + 0.05, y0, F + 0.02, fw2, h, 0.26, { name: 'Frame' });
    const sash = box(ctx, glass, x0 + 0.16, y0 + 0.16, F - 0.12, w - 0.32, h - 0.32, 0.07, {
      cast: false,
      name: 'SashGlass',
    });
    // Pivot the sash about its hinge edge.
    const hingeY = awning ? y0 + h - 0.16 : y0 + 0.16;
    sash.geometry = unitBox;
    sash.position.set(x0 + w / 2, (y0 + h / 2 + hingeY) / 2 + (awning ? -0.02 : 0.02), F + 0.18);
    sash.scale.set(w - 0.32, h - 0.32, 0.07);
    sash.rotation.x = awning ? 0.42 : -0.42;
    const stay = flatMat(ctx, METAL_COLOR, 0.4, 0.7);
    for (const sx of [x0 + 0.22, x0 + w - 0.22]) {
      const arm = box(ctx, stay, sx, awning ? y0 + 0.3 : y0 + h - 0.5, F + 0.05, 0.07, 0.9, 0.07, {
        cast: false,
        name: 'FrictionStay',
      });
      arm.rotation.x = awning ? 0.7 : -0.7;
    }
    box(ctx, stay, x0 + w / 2 - 0.4, awning ? y0 + 0.34 : y0 + h - 0.44, F + 0.34, 0.8, 0.09, 0.09, {
      cast: false,
      name: 'LatchHandle',
    });
    box(ctx, sillMat, x0 - 0.18, y0 - 0.18, F, w + 0.36, 0.2, 0.46, { name: 'Sill' });
    return;
  }

  // Skylight window: low wide roof-slot — raised curb + sloped glazing bars.
  if (el.kind === 'skylight-window') {
    const curb = flatMat(ctx, '#E8EDF3', 0.7);
    box(ctx, curb, x0 - 0.08, y0, F, w + 0.16, 0.34, 1.5, { name: 'SkylightCurb' });
    const pane = box(ctx, glass, x0 + 0.1, y0 + 0.3, F + 0.08, w - 0.2, 0.07, 1.34, {
      cast: false,
      name: 'SkylightGlass',
    });
    pane.rotation.x = -0.3;
    pane.position.y = y0 + h * 0.55;
    for (const fx of [0.33, 0.66]) {
      const bar = box(ctx, mullion, x0 + w * fx - 0.05, y0 + 0.3, F + 0.08, 0.1, 0.09, 1.34, {
        cast: false,
        name: 'GlazingBar',
      });
      bar.rotation.x = -0.3;
      bar.position.y = y0 + h * 0.55 + 0.05;
    }
    box(ctx, frame, x0 - 0.08, y0 + h - 0.24, F + 0.1, w + 0.16, 0.24, 0.3, { name: 'Frame' });
    return;
  }

  // Corner wrap window: front pane + perpendicular return pane wrapping
  // back along the side wall (true L), centre mullion on front (2D).
  if (el.kind === 'corner-window-wrap') {
    const dir = ctx.side === 'right' ? -1 : 1;
    const frameW = Math.min(w * 0.08, h * 0.1, 2.5 * IN);
    const returnW = w * 0.18;
    const frontW = w - returnW;
    const retDepth = Math.max(0.6, elementDepthFt(el));
    const mainX = dir > 0 ? x0 : x0 + returnW;
    const postX = dir > 0 ? x0 + frontW : x0 + returnW;
    if (fenestraOn(ctx)) {
      addFenestra(ctx, el, mainX + frameW, y0 + frameW, F - 0.03, frontW - frameW * 2, h - frameW * 2,
        el.curtainStyle ?? 'sheer-drapes');
    } else {
      box(ctx, glass, mainX + frameW, y0 + frameW, F - 0.06, frontW - frameW * 2, h - frameW * 2, 0.06, { cast: false, name: 'Glass' });
    }
    box(ctx, frame, mainX + frontW / 2 - 0.04, y0 + frameW, F - 0.06, 0.08, h - frameW * 2, 0.09, { cast: false, name: 'CornerWrapMullion' });
    box(ctx, frame, mainX, y0 + h - frameW, F - 0.08, frontW, frameW, 0.18, { name: 'Frame' });
    box(ctx, frame, mainX, y0, F - 0.08, frontW, frameW, 0.18, { name: 'Frame' });
    box(ctx, frame, dir > 0 ? mainX : mainX + frontW - frameW, y0, F - 0.08, frameW, h, 0.18, { name: 'Frame' });
    box(ctx, frame, postX - 0.07, y0, F - 0.1, 0.14, h, 0.2, { name: 'CornerFoldPost' });
    // Return pane perpendicular, running back from the corner post.
    box(ctx, glass, postX - 0.03, y0 + frameW, F - retDepth, 0.06, h - frameW * 2, retDepth, { cast: false, name: 'CornerReturnGlass' });
    box(ctx, flatMat(ctx, '#EFE6D4', 0.95), postX - 0.24, y0 + frameW + 0.04, F - retDepth + 0.1, 0.04, h - frameW * 2 - 0.08, retDepth - 0.2, { cast: false, name: 'ReturnSheerBacking' });
    box(ctx, frame, postX - 0.07, y0 + h - frameW, F - retDepth, 0.14, frameW, retDepth, { name: 'CornerReturnFrame' });
    box(ctx, frame, postX - 0.07, y0, F - retDepth, 0.14, frameW, retDepth, { name: 'CornerReturnFrame' });
    return;
  }

  // Holed: a REAL recess through wall (and cladding panel, when present)
  // — glass inside the opening, frame on the surface face, visible jambs,
  // room interior behind the pane. Only projecting kinds surface-mount.
  const holed = isHoled(ctx, el);
  const Z = F; // facade plane for frame / sill (setback-aware)
  // Real recess tunnel synced to 2D recessDepthInches; glazing sits at
  // its back plane instead of a fixed 7-inch paper-cut depth.
  const backZ = holed ? buildRecessTunnel3D(ctx, el, Z, x0, y0, w, h) : Z;
  const glassZ = holed ? backZ + 0.14 : F + 0.14;
  const mullZ = holed ? backZ + 0.24 : F + 0.24;
  const frameZ = holed ? backZ + 0.1 : Z + 0.04;
  const frameDepth = holed ? Math.min(0.32, Math.max(0.24, Z - backZ)) : 0.3;
  const divisions =
    el.divisions ??
    getDefaultDivisions(el.kind, el.style) ??
    (el.kind === 'fixed-picture-window' || el.kind === 'slit-window' ? 1 : 2);
  const fw = 0.28; // frame width
  // Stage 10 fenestra: ONE interior-mapping pane (room + curtains/blinds
  // + glass sheen) replaces the sheer-fold boxes + glass box. A
  // curtain-interior overlay owns the pane instead (its style/colour).
  const curtainOverlay = hasCurtainOverlay(ctx, el);
  const useFenestra = fenestraOn(ctx) && !curtainOverlay;
  if (useFenestra) {
    const style: FenestraStyle =
      el.curtainStyle ??
      (el.kind === 'fixed-picture-window' ? 'open-interior' : 'sheer-drapes');
    addFenestra(ctx, el, x0 + 0.12, y0 + 0.12, glassZ + 0.03, w - 0.24, h - 0.24, style);
  } else if (!(fenestraOn(ctx) && curtainOverlay)) {
    // Sheer curtains behind glass (ChatGPT-render look): warm white folds.
    if (el.kind !== 'fixed-picture-window') {
      const folds = Math.max(6, Math.round(w / 0.42));
      const curtainZ = holed ? glassZ - 0.16 : F + 0.04;
      for (let i = 0; i < folds; i++) {
        box(ctx, flatMat(ctx, i % 2 ? '#E9E2D4' : '#F7F2E7', 0.95), x0 + 0.14 + ((w - 0.28) * i) / folds, y0 + 0.14, curtainZ, ((w - 0.28) / folds) * 0.92, h - 0.28, 0.04, { cast: false, name: 'SheerCurtain' });
      }
    } else if (!holed) {
      box(ctx, flatMat(ctx, '#2E3944', 0.35, 0.2), x0 + 0.12, y0 + 0.12, F + 0.03, w - 0.24, h - 0.24, 0.04, { cast: false, name: 'DarkGlazingBacking' });
    }
    box(ctx, glass, x0 + 0.12, y0 + 0.12, glassZ, w - 0.24, h - 0.24, 0.06, { cast: false, name: 'Glass' });
  }
  // Frame bars, clearly proud of the wall / cladding face.
  box(ctx, frame, x0 - 0.06, y0 + h - fw, frameZ, w + 0.12, fw, frameDepth, { name: 'Frame' });
  box(ctx, frame, x0 - 0.06, y0, frameZ, w + 0.12, fw, frameDepth, { name: 'Frame' });
  box(ctx, frame, x0 - 0.06, y0, frameZ, fw, h, frameDepth, { name: 'Frame' });
  box(ctx, frame, x0 + w - fw + 0.06, y0, frameZ, fw, h, frameDepth, { name: 'Frame' });
  // Mullions at the glass plane. A horizontal transom exists in 2D ONLY on
  // transom/clerestory/louvered-top kinds — sliding & casement windows are
  // plain vertical panels, so no invented cross bar.
  if (divisions > 1) {
    for (let i = 1; i < divisions; i++) {
      const mx = x0 + (w * i) / divisions;
      box(ctx, mullion, mx - 0.055, y0 + 0.12, mullZ, 0.11, h - 0.24, 0.06, { cast: false, name: 'Mullion' });
    }
  }
  if (
    el.kind === 'casement-transom-window' ||
    el.kind === 'clerestory-window' ||
    el.kind === 'louvered-top-window'
  ) {
    const ty = el.kind === 'louvered-top-window' ? y0 + h * 0.72 : y0 + h * 0.68;
    box(ctx, mullion, x0 + 0.12, ty, mullZ, w - 0.24, 0.1, 0.08, { cast: false, name: 'Transom' });
    if (el.kind === 'louvered-top-window') {
      const slatMat = flatMat(ctx, '#6B7280', 0.55, 0.35);
      for (let sy = ty + 0.22; sy < y0 + h - 0.15; sy += 0.3) {
        const slat = box(ctx, slatMat, x0 + 0.18, sy, mullZ, w - 0.36, 0.06, 0.26, { cast: false, name: 'LouverSlat' });
        slat.rotation.x = -0.65;
      }
    }
  }

// Staircase glazing: horizontal transoms + stair-flight line behind glass.
  if (el.kind === 'staircase-glazing') {
    for (let ty = y0 + 2.6; ty < y0 + h - 0.6; ty += 2.6) {
      box(ctx, mullion, x0 + 0.12, ty, mullZ, w - 0.24, 0.1, 0.06, {
        cast: false,
        name: 'StairTransom',
      });
    }
    barBetween(ctx, flatMat(ctx, '#7C8DA6', 0.9), x0 + 0.25, y0 + 0.4, x0 + w - 0.25, y0 + h * 0.62, glassZ - 0.1, 0.16, 0.05, 'StairFlight');
  }
  // Slit window: horizontal transom dividers on tall spans.
  if (el.kind === 'slit-window' && h > 4) {
    for (let ty = y0 + h / 3; ty < y0 + h - 0.4; ty += h / 3) {
      box(ctx, mullion, x0 + 0.12, ty, mullZ, w - 0.24, 0.09, 0.06, {
        cast: false,
        name: 'SlitTransom',
      });
    }
  }
  // French window: classic muntin grid + lower kick rail + centre handles.
  if (el.kind === 'french-window') {
    for (let ty = y0 + h * 0.25; ty < y0 + h - 0.3; ty += h * 0.25) {
      box(ctx, frame, x0 + 0.14, ty, mullZ + 0.02, w - 0.28, 0.09, 0.05, {
        cast: false,
        name: 'FrenchMuntin',
      });
    }
    box(ctx, frame, x0 + 0.1, y0 + 0.28, mullZ, w - 0.2, 0.34, 0.08, {
      cast: false,
      name: 'KickRail',
    });
  }
  // Sliding windows: visible multi-track channels top and bottom.
  if (
    el.kind === 'four-track-sliding-window' ||
    el.style === 'sliding-2' ||
    el.style === 'sliding-3'
  ) {
    const track = flatMat(ctx, '#94A3B8', 0.45, 0.6);
    box(ctx, track, x0 + 0.08, y0 + h - 0.42, Z + 0.1, w - 0.16, 0.12, 0.34, {
      cast: false,
      name: 'TopTrack',
    });
    box(ctx, track, x0 + 0.08, y0 + 0.3, Z + 0.1, w - 0.16, 0.12, 0.34, {
      cast: false,
      name: 'BottomTrack',
    });
  }
  // Casement handles (triple casement / tilt-and-turn / stone-frame).
  if (
    el.kind === 'triple-casement-window' ||
    el.kind === 'tilt-and-turn-window' ||
    el.kind === 'stone-frame-window' ||
    el.style === 'french-casement'
  ) {
    const handle = flatMat(ctx, '#2B323C', 0.4, 0.7);
    const nH = Math.max(1, divisions);
    for (let i = 0; i < nH; i++) {
      const hx = x0 + ((i + 0.82) * w) / nH;
      box(ctx, handle, hx, y0 + h * 0.46, mullZ + 0.1, 0.05, 0.34, 0.05, {
        cast: false,
        name: 'CasementHandle',
      });
    }
    if (el.kind === 'tilt-and-turn-window') {
      for (const hy of [y0 + h * 0.2, y0 + h * 0.78]) {
        box(ctx, handle, x0 + 0.18, hy, mullZ + 0.06, 0.14, 0.4, 0.08, {
          cast: false,
          name: 'Hinge',
        });
      }
    }
  }

  // Vendor sash construction: each division is a real sash with its own
  // stiles/rails and glazing bead, inside the element box — not one glass
  // sheet with lines on it. Fixed/ribbon/clerestory get bead only.
  {
    const sashMat = flatMat(ctx, el.color && el.color !== '#FFFFFF' ? shadeHex(el.color, 1.15) : shadeHex(FRAME_COLOR, 1.12), 0.5, 0.35);
    const beadMat = flatMat(ctx, '#94A3B8', 0.45, 0.6);
    const nSash = Math.max(1, divisions);
    for (let i = 0; i < nSash; i++) {
      const sx = x0 + (w * i) / nSash + 0.3;
      const sw = w / nSash - 0.6;
      if (sw < 0.35) continue;
      const sy = y0 + 0.3;
      const sh = h - 0.6;
      box(ctx, sashMat, sx, sy, mullZ + 0.03, 0.13, sh, 0.09, { cast: false, name: 'SashStile' });
      box(ctx, sashMat, sx + sw - 0.13, sy, mullZ + 0.03, 0.13, sh, 0.09, { cast: false, name: 'SashStile' });
      box(ctx, sashMat, sx + 0.13, sy + sh - 0.13, mullZ + 0.03, sw - 0.26, 0.13, 0.09, { cast: false, name: 'SashRail' });
      box(ctx, sashMat, sx + 0.13, sy, mullZ + 0.03, sw - 0.26, 0.16, 0.09, { cast: false, name: 'SashBottomRail' });
      box(ctx, beadMat, sx + 0.16, sy + 0.18, mullZ + 0.1, sw - 0.32, 0.05, 0.04, { cast: false, name: 'GlazingBead' });
      box(ctx, beadMat, sx + 0.16, sy + sh - 0.23, mullZ + 0.1, sw - 0.32, 0.05, 0.04, { cast: false, name: 'GlazingBead' });
    }
    const hw = flatMat(ctx, '#39424D', 0.4, 0.7);
    const isSliding = el.kind === 'four-track-sliding-window' || el.style === 'sliding-2' || el.style === 'sliding-3' || el.kind === 'window';
    const isCasement = ['triple-casement-window','tilt-and-turn-window','casement-transom-window','french-window','stone-frame-window'].includes(el.kind) || el.style === 'french-casement';
    if (isSliding && el.kind !== 'fixed-picture-window') {
      // Recessed pull + centre lock + visible bottom rollers.
      box(ctx, hw, x0 + w / 2 - 0.045, y0 + h * 0.46, mullZ + 0.16, 0.09, 0.5, 0.08, { cast: false, name: 'SlidingRecessedPull' });
      box(ctx, flatMat(ctx, '#334155', 0.45, 0.7), x0 + w / 2 - 0.14, y0 + h * 0.44 + 0.95, mullZ + 0.14, 0.28, 0.22, 0.1, { cast: false, name: 'SlidingLock' });
      for (let i = 0; i < nSash; i++) {
        const rx = x0 + (w * (i + 0.5)) / nSash;
        const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14), hw);
        roller.rotation.x = Math.PI / 2;
        roller.position.set(rx, y0 + 0.34, mullZ + 0.12);
        roller.name = 'SashRoller';
        addObj(ctx, roller);
      }
      // Drainage slots in the bottom track.
      for (let dx = x0 + 0.8; dx < x0 + w - 0.5; dx += 1.6) {
        box(ctx, flatMat(ctx, '#334155', 0.8), dx, y0 + 0.3, Z + 0.42, 0.42, 0.07, 0.04, { cast: false, name: 'DrainageSlot' });
      }
    }
    if (isCasement) {
      for (let i = 0; i < nSash; i++) {
        const hx = x0 + (w * (i + 0.86)) / nSash;
        box(ctx, hw, hx - 0.035, y0 + h * 0.44, mullZ + 0.14, 0.07, 0.42, 0.05, { cast: false, name: 'HandleBackplate' });
        box(ctx, hw, hx - 0.26, y0 + h * 0.44 + 0.32, mullZ + 0.2, 0.26, 0.06, 0.06, { cast: false, name: 'CasementLever' });
        const hingeX = x0 + (w * i) / nSash + 0.34;
        for (const hy of [y0 + h * 0.18, y0 + h * 0.78]) {
          const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.44, 12), hw);
          barrel.position.set(hingeX, hy, mullZ + 0.14);
          barrel.name = 'CasementHinge';
          addObj(ctx, barrel);
        }
      }
    }
  }
  // Projecting stone sill below the window.
  const stoneFrame = el.kind === 'stone-frame-window';
  const projectedSill = el.kind === 'projected-stone-sill-window';
  const sillD = stoneFrame || projectedSill ? 0.62 : 0.45;
  const sillH = stoneFrame || projectedSill ? 0.3 : 0.22;
  box(ctx, sillMat, x0 - 0.2, y0 - sillH + 0.04, Z, w + 0.4, sillH, sillD, { name: 'Sill' });
  box(ctx, flatMat(ctx, shadeHex(STONE_SILL_COLOR, 0.68), 0.85), x0 - 0.08, y0 - sillH - 0.02, Z + sillD - 0.14, w + 0.16, 0.06, 0.06, { cast: false, name: 'SillDripGroove' });
  for (const ex of [x0 - 0.2, x0 + w + 0.08]) {
    box(ctx, sillMat, ex, y0 - sillH + 0.04, Z, 0.12, sillH + 0.1, sillD, { cast: false, name: 'SillEndCap' });
  }
if (projectedSill) {
    // Overhanging stone lintel band above + twin corbel lugs under the sill.
    const stoneCol =
      el.color && el.color !== '#FFFFFF' ? el.color : '#CBBFA9';
    const stoneMat = texturedMat(ctx, 'stone', stoneCol, w, 1, 0.85);
    box(ctx, stoneMat, x0 - 0.34, y0 + h + 0.06, Z + 0.02, w + 0.68, 0.52, 0.56, {
      name: 'StoneLintel',
    });
    for (const cx of [x0 + w * 0.16, x0 + w * 0.84]) {
      box(ctx, stoneMat, cx - 0.22, y0 - 0.72, Z + 0.04, 0.44, 0.5, 0.44, {
        name: 'SillCorbel',
      });
    }
  }
  if (stoneFrame) {
    // Wide bevelled stone surround (2D: stone border ~1/6 of window width,
    // stone-textured, projecting) + a darker inner bevel strip.
    const stoneCol =
      el.color && el.color !== '#FFFFFF' ? el.color : '#CBBFA9';
    const stoneMat = texturedMat(ctx, 'stone', stoneCol, w, h, 0.85);
    const bw = Math.max(0.45, Math.min(0.85, w * 0.16));
    box(ctx, stoneMat, x0 - bw, y0 - bw * 0.4, Z + 0.02, bw, h + bw * 1.4, 0.44, { name: 'StoneSurround' });
    box(ctx, stoneMat, x0 + w, y0 - bw * 0.4, Z + 0.02, bw, h + bw * 1.4, 0.44, { name: 'StoneSurround' });
    box(ctx, stoneMat, x0 - bw, y0 + h, Z + 0.02, w + bw * 2, bw, 0.44, { name: 'StoneSurround' });
    box(ctx, stoneMat, x0 - bw, y0 - bw, Z, w + bw * 2, bw * 0.6, 0.4, { name: 'StoneSurroundSill' });
    const bevel = flatMat(ctx, shadeHex(stoneCol, 0.72), 0.85);
    box(ctx, bevel, x0 - 0.12, y0, Z + 0.44, 0.12, h, 0.07, { cast: false, name: 'StoneBevel' });
    box(ctx, bevel, x0 + w, y0, Z + 0.44, 0.12, h, 0.07, { cast: false, name: 'StoneBevel' });
    box(ctx, bevel, x0 - 0.12, y0 + h, Z + 0.44, w + 0.24, 0.12, 0.07, { cast: false, name: 'StoneBevel' });
  }
  // Window border styles (2D): thick / projecting / contrasting surrounds.
  if (!stoneFrame && el.borderStyle && el.borderStyle !== 'minimal') {
    const bw = el.borderStyle === 'thick' ? 0.42 : 0.5;
    const bMat =
      el.borderStyle === 'contrasting'
        ? flatMat(ctx, '#334155', 0.7)
        : flatMat(ctx, '#E8EDF3', 0.65);
    const bd = el.borderStyle === 'projecting' ? 0.52 : 0.36;
    box(ctx, bMat, x0 - bw, y0, Z, bw, h, bd, { name: 'BorderSurround' });
    box(ctx, bMat, x0 + w, y0, Z, bw, h, bd, { name: 'BorderSurround' });
    box(ctx, bMat, x0 - bw, y0 + h, Z, w + bw * 2, bw, bd, { name: 'BorderSurround' });
  }

  // Premium Window surround (v17.76, old 3D parity with Studio 3D):
  // stepped architrave + bronze inlay + projecting sill. Off = old look.
  if (readStoredPremium() && el.kind === 'window') {
    const a = el.borderStyle === 'thick' || el.borderStyle === 'projecting' ? 0.42 : 0.27;
    const surHex = el.borderStyle === 'contrasting' ? '#2E2A26' : (el.color ?? '#F3EDE0');
    const sur = texturedMat(ctx, 'stone', surHex, w, 1, 0.82);
    const surLight = flatMat(ctx, shadeHex(surHex, 1.12), 0.8);
    const inlay = flatMat(ctx, el.accentColor ?? '#B5895E', 0.35, 0.8);
    const Zp = F - 0.06;
    box(ctx, sur, x0 - a, y0 - a * 0.4, Zp, a, h + a * 1.4, 0.42, { name: 'PremiumArchitrave' });
    box(ctx, sur, x0 + w, y0 - a * 0.4, Zp, a, h + a * 1.4, 0.42, { name: 'PremiumArchitrave' });
    box(ctx, sur, x0 - a, y0 + h, Zp, w + a * 2, a, 0.42, { name: 'PremiumArchitrave' });
    box(ctx, surLight, x0 - a * 0.45, y0, F + 0.3, a * 0.45, h, 0.1, { cast: false, name: 'PremiumStep' });
    box(ctx, surLight, x0 + w, y0, F + 0.3, a * 0.45, h, 0.1, { cast: false, name: 'PremiumStep' });
    box(ctx, inlay, x0 - a * 0.72, y0 + 0.06, F + 0.34, 0.035, h - 0.12, 0.04, { cast: false, name: 'PremiumInlay' });
    box(ctx, inlay, x0 + w + a * 0.72 - 0.035, y0 + 0.06, F + 0.34, 0.035, h - 0.12, 0.04, { cast: false, name: 'PremiumInlay' });
    box(ctx, sur, x0 - a - 0.07, y0 - 0.17, F - 0.1, w + a * 2 + 0.14, 0.17, 0.62, { name: 'PremiumSill' });
    box(ctx, inlay, x0 - a - 0.07, y0 - 0.035, F + 0.48, w + a * 2 + 0.14, 0.035, 0.04, { cast: false, name: 'PremiumSillInlay' });
  }

  // Safety grille: slim vertical bars in front of the glass.
  if (el.kind === 'grille-window' || el.style === 'safety-grill') {
    const bar = flatMat(ctx, METAL_COLOR, 0.4, 0.7);
    for (let gx = x0 + 0.5; gx < x0 + w - 0.3; gx += 0.55) {
      box(ctx, bar, gx, y0 + 0.15, Z + 0.05, 0.07, h - 0.3, 0.07, { cast: false, name: 'GrilleBar' });
    }
    for (const gy of [y0 + 0.22, y0 + h / 2, y0 + h - 0.3]) {
      box(ctx, bar, x0 + 0.12, gy, Z + 0.03, w - 0.24, 0.09, 0.09, { cast: false, name: 'GrilleRail' });
    }
  }
}

// --- Vendor-grade door hardware / panel helpers (2026-12-13 door batch) ---
// Raised-and-fielded panel: recessed field, stepped moulding frame and a
// raised centre panel — the way a real teak/flush vendor door is built,
// instead of one flat slab stuck on the leaf.
function raisedPanel(
  ctx: BuildCtx,
  leafColor: string,
  x: number, y: number, z: number, w: number, h: number
): void {
  if (w < 0.3 || h < 0.3) return;
  const field = flatMat(ctx, shadeHex(leafColor, 0.74), 0.62);
  const mould = flatMat(ctx, shadeHex(leafColor, 0.88), 0.55);
  const raised = flatMat(ctx, shadeHex(leafColor, 1.04), 0.5);
  box(ctx, field, x, y, z, w, h, 0.035, { cast: false, name: 'DoorPanelField' });
  const t = Math.min(0.11, w * 0.14, h * 0.14);
  box(ctx, mould, x, y, z + 0.03, w, t, 0.05, { cast: false, name: 'WallPanelMoulding' });
  box(ctx, mould, x, y + h - t, z + 0.03, w, t, 0.05, { cast: false, name: 'WallPanelMoulding' });
  box(ctx, mould, x, y + t, z + 0.03, t, h - t * 2, 0.05, { cast: false, name: 'WallPanelMoulding' });
  box(ctx, mould, x + w - t, y + t, z + 0.03, t, h - t * 2, 0.05, { cast: false, name: 'WallPanelMoulding' });
  const ix = x + t + 0.07, iy = y + t + 0.07;
  const iw = w - (t + 0.07) * 2, ih = h - (t + 0.07) * 2;
  if (iw > 0.12 && ih > 0.12) {
    box(ctx, raised, ix, iy, z + 0.05, iw, ih, 0.055, { cast: false, name: 'RaisedPanel' });
  }
}

/** Lever handle on a backplate with key cylinder below — real hardware,
 *  not a floating sphere. dir: lever points left (-1) or right (+1). */
function leverHandle(
  ctx: BuildCtx, x: number, y: number, z: number, dir: 1 | -1,
  metal: THREE.Material
): void {
  box(ctx, metal, x - 0.09, y - 0.52, z, 0.18, 1.05, 0.045, { cast: false, name: 'HandleBackplate' });
  const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 20), metal);
  rose.rotation.x = Math.PI / 2;
  rose.position.set(x, y + 0.28, z + 0.08);
  rose.name = 'HandleRose';
  addObj(ctx, rose);
  // Lever arm with a slight return at the end.
  box(ctx, metal, dir > 0 ? x : x - 0.62, y + 0.23, z + 0.14, 0.62, 0.09, 0.09, { cast: false, name: 'LeverHandle' });
  box(ctx, metal, dir > 0 ? x + 0.55 : x - 0.62, y + 0.1, z + 0.14, 0.09, 0.2, 0.09, { cast: false, name: 'LeverReturn' });
  const key = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.06, 16), metal);
  key.rotation.x = Math.PI / 2;
  key.position.set(x, y - 0.28, z + 0.05);
  key.name = 'KeyCylinder';
  addObj(ctx, key);
}

/** Long vertical pull handle on two standoff feet (main-door vendor look). */
function pullHandle(
  ctx: BuildCtx, x: number, y: number, z: number, len: number,
  metal: THREE.Material
): void {
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, len, 16), metal);
  bar.position.set(x, y + len / 2, z + 0.22);
  bar.castShadow = true;
  bar.name = 'PullHandle';
  addObj(ctx, bar);
  for (const fy of [y + 0.18, y + len - 0.18]) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 12), metal);
    foot.rotation.x = Math.PI / 2;
    foot.position.set(x, fy, z + 0.1);
    foot.name = 'PullHandleFoot';
    addObj(ctx, foot);
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 16), metal);
    boss.rotation.x = Math.PI / 2;
    boss.position.set(x, fy, z + 0.02);
    boss.name = 'PullHandleBoss';
    addObj(ctx, boss);
  }
}

/** Three butt hinges down the hinge edge of a leaf. */
function doorHinges(
  ctx: BuildCtx, x: number, y0: number, h: number, z: number,
  metal: THREE.Material
): void {
  for (const fy of [0.14, 0.5, 0.86]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.42, 12), metal);
    barrel.position.set(x, y0 + h * fy, z);
    barrel.name = 'Hinge';
    addObj(ctx, barrel);
    box(ctx, metal, x - 0.02, y0 + h * fy - 0.19, z - 0.03, 0.16, 0.38, 0.035, { cast: false, name: 'HingeLeaf' });
  }
}

/** Glazed leaf framing: stiles + top/mid/bottom rails around glass so a
 *  glass door reads as a framed door, never a bare glass sheet. */
function glazedLeafFrame(
  ctx: BuildCtx, frameMat: THREE.Material,
  x: number, y: number, z: number, w: number, h: number,
  opts?: { midRailY?: number; kickH?: number }
): void {
  const st = Math.min(0.34, w * 0.16);
  box(ctx, frameMat, x, y, z, st, h, 0.16, { name: 'DoorStile' });
  box(ctx, frameMat, x + w - st, y, z, st, h, 0.16, { name: 'DoorStile' });
  box(ctx, frameMat, x + st, y + h - 0.34, z, w - st * 2, 0.34, 0.16, { name: 'DoorTopRail' });
  const kick = opts?.kickH ?? 0.85;
  box(ctx, frameMat, x + st, y, z, w - st * 2, kick, 0.16, { name: 'DoorKickRail' });
  if (opts?.midRailY !== undefined) {
    box(ctx, frameMat, x + st, y + opts.midRailY, z, w - st * 2, 0.3, 0.16, { name: 'DoorMidRail' });
  }
}

function buildDoor(ctx: BuildCtx, el: FacadeElement): void {
  const F = faceZFor(ctx, el);
  const D = ctx.depth;
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  // Rolling shutter / sectional garage door: grey metal slatted curtain with
  // roller hood, side guide channels and heavy bottom lock rail (2D look) —
  // NOT a flat brown wooden door.
  if (el.kind === 'rolling-shutter' || el.kind === 'sectional-garage-door') {
    const Fz = faceZFor(ctx, el);
    const grey =
      el.color && el.color !== '#FFFFFF' ? el.color : '#DDE3EA';
    const curtain = texturedMat(ctx, 'shutter', grey, w, h, 0.45);
    const trim = flatMat(ctx, shadeHex(grey, 0.88), 0.5, 0.45);
    const dark = flatMat(ctx, '#475569', 0.5, 0.5);
    const hoodH = Math.min(1.1, h * 0.14);
    const trackW = Math.min(0.35, w * 0.06);
    const bottomH = Math.min(0.45, h * 0.07);
    // Curtain, slightly recessed between the guide channels.
    box(ctx, curtain, x0 + trackW, y0 + bottomH, Fz - 0.12, w - trackW * 2, h - hoodH - bottomH, 0.14, { name: 'ShutterCurtain' });
    // Roller hood box across the top, projecting.
    box(ctx, trim, x0, y0 + h - hoodH, Fz - 0.1, w, hoodH, 0.75, { name: 'ShutterHood' });
    box(ctx, dark, x0, y0 + h - hoodH - 0.09, Fz + 0.55, w, 0.09, 0.1, { cast: false, name: 'ShutterHoodLip' });
    // Horizontal slat ribs so the curtain reads as rolled steel, not cloth.
    for (let sy = y0 + bottomH + 0.42; sy < y0 + h - hoodH - 0.15; sy += 0.42) {
      box(ctx, trim, x0 + trackW, sy, Fz + 0.02, w - trackW * 2, 0.055, 0.05, { cast: false, name: 'ShutterSlatRib' });
    }
    const shutterLock = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 16), dark);
    shutterLock.rotation.x = Math.PI / 2;
    shutterLock.position.set(x0 + w / 2, y0 + bottomH * 0.55, Fz + 0.32);
    shutterLock.name = 'ShutterLock';
    addObj(ctx, shutterLock);
    // Side guide channels.
    box(ctx, trim, x0, y0, Fz - 0.05, trackW, h - hoodH, 0.4, { name: 'ShutterTrack' });
    box(ctx, trim, x0 + w - trackW, y0, Fz - 0.05, trackW, h - hoodH, 0.4, { name: 'ShutterTrack' });
    // Heavy bottom lock rail + pull handles.
    box(ctx, flatMat(ctx, shadeHex(grey, 1.06), 0.45, 0.4), x0 + trackW, y0, Fz - 0.02, w - trackW * 2, bottomH, 0.3, { name: 'ShutterBottomRail' });
    for (const hx of [x0 + w * 0.32, x0 + w * 0.68]) {
      box(ctx, dark, hx - 0.35, y0 + bottomH * 0.42, Fz + 0.3, 0.7, 0.09, 0.09, { cast: false, name: 'ShutterHandle' });
    }
    if (el.kind === 'sectional-garage-door') {
      // Section joints + small top windows row.
      for (let i = 1; i < 4; i++) {
        box(ctx, dark, x0 + trackW, y0 + (h * i) / 4, Fz + 0.04, w - trackW * 2, 0.07, 0.05, { cast: false });
      }
      const nWin = Math.max(2, Math.floor(w / 2.2));
      for (let i = 0; i < nWin; i++) {
        const wx = x0 + ((i + 0.5) * w) / nWin;
        box(ctx, glassMat(ctx), wx - 0.55, y0 + h - hoodH - 1.15, Fz + 0.04, 1.1, 0.7, 0.05, { cast: false, name: 'GarageWindow' });
      }
    }
    return;
  }
// Arched doors: semicircular head with glazed fanlight (single) or twin
  // panelled leaves under an arch (double).
  if (
    el.kind === 'arched-top-door' ||
    el.kind === 'arched-double-door' ||
    el.style === 'arched'
  ) {
    const leafCol =
      el.color && el.color !== '#FFFFFF' ? el.color : WOOD_COLOR;
    const leafMat = texturedMat(ctx, 'teak', leafCol, w, h, 0.65);
    const frameMat = flatMat(ctx, shadeHex(leafCol, 0.72), 0.6);
    const springY = y0 + Math.max(0, h - w / 2);
    if (isHoled(ctx, el)) buildSpandrel(ctx, el, archSpandrelShape(w, h), 'ArchSpandrel');
    extrudeShape(ctx, leafMat, archShape(w - 0.24, h - 0.12), x0 + 0.12, y0 + 0.04, Math.min(F, D) - 0.18, 0.14, 'ArchedLeaf');
    extrudeShape(ctx, frameMat, archRingShape(w, h, 0.32), x0, y0, F + 0.04, 0.28, 'ArchCasing');
    // Transom rail at spring line + radial fan muntins in the head.
    box(ctx, frameMat, x0 + 0.12, springY, F - 0.02, w - 0.24, 0.16, 0.1, {
      cast: false,
      name: 'ArchTransom',
    });
    if (el.kind === 'arched-top-door') {
      // Glazed semicircular fanlight over the leaf.
      const fanShape = new THREE.Shape();
      fanShape.absarc(0, 0, w / 2 - 0.3, 0, Math.PI, false);
      fanShape.lineTo(-(w / 2 - 0.3), 0);
      extrudeShape(ctx, glassMat(ctx), fanShape, x0 + w / 2, springY + 0.16, F - 0.04, 0.06, 'FanlightGlass');
      for (const a of [0.5, 1.05, 1.57, 2.09, 2.64]) {
        barBetween(
          ctx,
          frameMat,
          x0 + w / 2,
          springY + 0.16,
          x0 + w / 2 + Math.cos(a) * (w / 2 - 0.34),
          springY + 0.16 + Math.sin(a) * (w / 2 - 0.34),
          F + 0.04,
          0.08,
          0.06,
          'FanMuntin'
        );
      }
    }
    // Panel mouldings + handles.
    const leaves = el.kind === 'arched-double-door' ? 2 : 1;
    for (let i = 0; i < leaves; i++) {
      const lx = x0 + 0.34 + (i * (w - 0.68)) / leaves;
      const lw = (w - 0.68) / leaves - 0.16;
      raisedPanel(ctx, leafCol, lx, y0 + h * 0.42, F - 0.02, lw, Math.max(0.5, springY - y0 - h * 0.42 - 0.34));
      raisedPanel(ctx, leafCol, lx, y0 + 0.42, F - 0.02, lw, h * 0.26);
    }
    if (leaves === 2) {
      box(ctx, frameMat, x0 + w / 2 - 0.07, y0 + 0.06, F - 0.04, 0.14, springY - y0 - 0.06, 0.16, { name: 'MeetingStile' });
    }
    const brass = flatMat(ctx, BRASS_COLOR, 0.32, 0.88);
    if (leaves === 2) {
      pullHandle(ctx, x0 + w / 2 - 0.34, y0 + h * 0.34, F + 0.02, h * 0.3, brass);
      pullHandle(ctx, x0 + w / 2 + 0.34, y0 + h * 0.34, F + 0.02, h * 0.3, brass);
    } else {
      leverHandle(ctx, x0 + w - 0.62, y0 + 3.05, F + 0.04, -1, brass);
    }
    doorHinges(ctx, x0 + 0.3, y0, springY - y0, F + 0.02, brass);
    if (leaves === 2) doorHinges(ctx, x0 + w - 0.3, y0, springY - y0, F + 0.02, brass);
    return;
  }

  // Bi-fold door: hinged leaves shown part-folded (accordion), overhead track.
  if (el.kind === 'bi-fold-door') {
    const leafCol =
      el.color && el.color !== '#FFFFFF' ? el.color : WOOD_COLOR;
    const leafMat = texturedMat(ctx, 'teak', leafCol, w, h, 0.65);
    const frameMat = flatMat(ctx, shadeHex(leafCol, 0.72), 0.6);
    if (!isHoled(ctx, el)) {
      box(ctx, flatMat(ctx, '#5A6B7D', 0.95), x0, y0, F - 0.3, w, h, 0.08, {
        cast: false,
        name: 'Reveal',
      });
    }
    box(ctx, frameMat, x0, y0 + h - 0.3, F + 0.04, w, 0.3, 0.3, { name: 'TrackRail' });
    const leaves = Math.max(2, el.divisions ?? 3);
    const leafW = w / leaves;
    for (let i = 0; i < leaves; i++) {
      const leaf = box(ctx, leafMat, 0, 0, 0, leafW - 0.1, h - 0.5, 0.12, {
        name: 'BiFoldLeaf',
      });
      const fold = i % 2 === 0 ? 0.14 : -0.14; // near-flat: Front Ortho must read like the 2D
      leaf.position.set(
        x0 + leafW * (i + 0.5),
        y0 + h / 2 - 0.12,
        F - 0.05 + Math.abs(fold) * 0.32
      );
      leaf.rotation.y = fold;
      raisedPanel(ctx, leafCol, x0 + leafW * i + 0.24, y0 + h * 0.52, F + 0.1, leafW - 0.48, h * 0.34);
      raisedPanel(ctx, leafCol, x0 + leafW * i + 0.24, y0 + 0.5, F + 0.1, leafW - 0.48, h * 0.34);
      if (i > 0) doorHinges(ctx, x0 + leafW * i, y0 + 0.25, h - 0.8, F + 0.14, flatMat(ctx, BRASS_COLOR, 0.32, 0.88));
    }
    box(ctx, flatMat(ctx, BRASS_COLOR, 0.35, 0.85), x0 + w - 0.55, y0 + 3, F + 0.42, 0.09, 0.9, 0.09, {
      cast: false,
      name: 'PullHandle',
    });
    return;
  }

  // Pocket sliding door: leaf half-slid into the wall pocket, overhead track
  // with roller carriages, flush pocket pull.
  if (el.kind === 'pocket-sliding-door') {
    const leafCol =
      el.color && el.color !== '#FFFFFF' ? el.color : WOOD_COLOR;
    const leafMat = texturedMat(ctx, 'teak', leafCol, w, h, 0.65);
    const frameMat = flatMat(ctx, shadeHex(leafCol, 0.72), 0.6);
    if (!isHoled(ctx, el)) {
      box(ctx, flatMat(ctx, '#5A6B7D', 0.95), x0, y0, F - 0.3, w, h, 0.08, {
        cast: false,
        name: 'PocketReveal',
      });
    }
    box(ctx, frameMat, x0, y0 + h - 0.26, F + 0.06, w, 0.26, 0.3, {
      name: 'SlidingTrack',
    });
    for (const rx of [x0 + w * 0.3, x0 + w * 0.72]) {
      const roller = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, 0.1, 16),
        flatMat(ctx, METAL_COLOR, 0.4, 0.7)
      );
      roller.rotation.x = Math.PI / 2;
      roller.position.set(rx, y0 + h - 0.42, F + 0.2);
      roller.name = 'RollerCarriage';
      addObj(ctx, roller);
    }
    // Full leaf in the opening (2D reading); pocket mouth groove at left
    // shows where it slides away. Leaf thickness + edge stile are real.
    box(ctx, leafMat, x0 + 0.3, y0 + 0.08, F - 0.1, w - 0.6, h - 0.44, 0.17, {
      name: 'PocketLeaf',
    });
    raisedPanel(ctx, leafCol, x0 + 0.58, y0 + h * 0.54, F + 0.08, w - 1.16, h * 0.3);
    raisedPanel(ctx, leafCol, x0 + 0.58, y0 + 0.5, F + 0.08, w - 1.16, h * 0.32);
    box(ctx, frameMat, x0, y0, F + 0.02, 0.3, h, 0.26, { name: 'PocketJamb' });
    box(ctx, frameMat, x0 + w - 0.3, y0, F + 0.02, 0.3, h, 0.26, { name: 'PocketJamb' });
    box(ctx, flatMat(ctx, shadeHex(leafCol, 0.5), 0.7), x0 + 0.34, y0 + 0.2, F + 0.1, 0.07, h - 0.7, 0.05, { cast: false, name: 'PocketGroove' });
    box(ctx, flatMat(ctx, BRASS_COLOR, 0.35, 0.85), x0 + w * 0.52, y0 + 3, F + 0.08, 0.3, 0.55, 0.06, {
      cast: false,
      name: 'PocketPull',
    });
    return;
  }


  // Door with sidelights / double foyer: sidelights + transom live INSIDE
  // the element box in 2D (sideW ~22% each side, transom across the top for
  // the foyer). Old 3D drew a full-width leaf with sidelights spilling
  // outside the box — Front Ortho never matched.
  if (el.kind === 'door-with-sidelights' || el.kind === 'double-foyer-entrance') {
    const leafCol = el.color && el.color !== '#FFFFFF' ? el.color : (el.kind === 'double-foyer-entrance' ? '#5E3E29' : WOOD_COLOR);
    const leafMat = texturedMat(ctx, 'teak', leafCol, w, h, 0.55);
    const frameMat = flatMat(ctx, shadeHex(leafCol, 0.72), 0.55);
    const brass = flatMat(ctx, BRASS_COLOR, 0.32, 0.88);
    const holedSL = isHoled(ctx, el);
    const leafZSL = holedSL ? D - 0.55 : F + 0.16;
    const zFace = F;
    // Outer frame clamped to the box.
    box(ctx, frameMat, x0, y0, zFace + 0.04, 0.3, h, 0.3, { name: 'Frame' });
    box(ctx, frameMat, x0 + w - 0.3, y0, zFace + 0.04, 0.3, h, 0.3, { name: 'Frame' });
    box(ctx, frameMat, x0, y0 + h - 0.3, zFace + 0.04, w, 0.3, 0.3, { name: 'Frame' });
    const transomH = el.kind === 'double-foyer-entrance' ? h * 0.16 : 0;
    const doorTop = y0 + h - 0.3 - transomH;
    if (transomH > 0) {
      box(ctx, glassMat(ctx), x0 + 0.3, doorTop + 0.14, leafZSL + 0.08, w - 0.6, transomH - 0.14, 0.06, { cast: false, name: 'TransomGlass' });
      box(ctx, frameMat, x0 + 0.3, doorTop, zFace + 0.04, w - 0.6, 0.16, 0.28, { name: 'TransomRail' });
      for (let i = 1; i < 4; i++) {
        box(ctx, frameMat, x0 + (w * i) / 4 - 0.05, doorTop + 0.14, leafZSL + 0.14, 0.1, transomH - 0.14, 0.06, { cast: false, name: 'TransomMuntin' });
      }
    }
    const sideW = Math.min(w * 0.22, 1.6);
    const jamb = 0.22;
    const centerX = x0 + 0.3 + sideW + jamb;
    const centerW = w - 0.6 - (sideW + jamb) * 2;
    const doorH = doorTop - y0 - 0.1;
    // Sidelights: 3 stacked panes each side (2D).
    for (const sx of [x0 + 0.3, x0 + w - 0.3 - sideW]) {
      box(ctx, glassMat(ctx), sx, y0 + 0.14, leafZSL + 0.08, sideW, doorH - 0.14, 0.06, { cast: false, name: 'SidelightGlass' });
      for (let i = 1; i < 3; i++) {
        box(ctx, frameMat, sx, y0 + (doorH * i) / 3, leafZSL + 0.14, sideW, 0.1, 0.06, { cast: false, name: 'SidelightRail' });
      }
      box(ctx, frameMat, sx === x0 + 0.3 ? sx + sideW : sx - jamb, y0, zFace + 0.04, jamb, doorH + 0.1, 0.28, { name: 'SidelightJamb' });
    }
    // Centre leaf/leaves with raised panels.
    const leavesSL = el.kind === 'double-foyer-entrance' ? 2 : 1;
    const leafW = centerW / leavesSL;
    for (let i = 0; i < leavesSL; i++) {
      const lx = centerX + i * leafW;
      box(ctx, leafMat, lx + 0.04, y0 + 0.1, leafZSL, leafW - 0.08, doorH - 0.1, 0.17, { name: 'Leaf' });
      raisedPanel(ctx, leafCol, lx + 0.3, y0 + doorH * 0.54, leafZSL + 0.18, leafW - 0.6, doorH * 0.34);
      raisedPanel(ctx, leafCol, lx + 0.3, y0 + 0.5, leafZSL + 0.18, leafW - 0.6, doorH * 0.34);
    }
    if (leavesSL === 2) {
      pullHandle(ctx, centerX + centerW / 2 - 0.34, y0 + doorH * 0.32, leafZSL + 0.2, doorH * 0.3, brass);
      pullHandle(ctx, centerX + centerW / 2 + 0.34, y0 + doorH * 0.32, leafZSL + 0.2, doorH * 0.3, brass);
      doorHinges(ctx, centerX + 0.1, y0 + 0.1, doorH - 0.2, leafZSL + 0.2, brass);
      doorHinges(ctx, centerX + centerW - 0.1, y0 + 0.1, doorH - 0.2, leafZSL + 0.2, brass);
    } else {
      leverHandle(ctx, centerX + centerW - 0.55, y0 + 3.05, leafZSL + 0.2, -1, brass);
      doorHinges(ctx, centerX + 0.1, y0 + 0.1, doorH - 0.2, leafZSL + 0.2, brass);
    }
    // Stone threshold inside the box width.
    box(ctx, flatMat(ctx, STONE_SILL_COLOR, 0.7), x0, y0, zFace - 0.05, w, 0.14, 0.55, { name: 'Threshold' });
    if (y0 < 3) {
      const stepMat = flatMat(ctx, STONE_SILL_COLOR, 0.8);
      box(ctx, stepMat, x0, -0.5, D, w, 0.5, 1.4, { cast: false, name: 'Step' });
      box(ctx, stepMat, x0, 0, D, w, 0.5, 0.9, { name: 'Step' });
    }
    return;
  }

  // Steel security door: steel frame + diamond mesh + mid-rail + kick
  // plate. No wooden leaf behind the mesh (old 3D showed wood panels).
  if (el.kind === 'steel-security-door') {
    const steelCol = el.color && el.color !== '#FFFFFF' ? el.color : '#3F4756';
    const steel = flatMat(ctx, steelCol, 0.42, 0.72);
    const holedSS = isHoled(ctx, el);
    const leafZSS = holedSS ? D - 0.5 : F + 0.16;
    const zFace = F;
    box(ctx, steel, x0, y0, zFace + 0.04, 0.3, h, 0.3, { name: 'Frame' });
    box(ctx, steel, x0 + w - 0.3, y0, zFace + 0.04, 0.3, h, 0.3, { name: 'Frame' });
    box(ctx, steel, x0, y0 + h - 0.3, zFace + 0.04, w, 0.3, 0.3, { name: 'Frame' });
    // Leaf frame stiles/rails.
    box(ctx, steel, x0 + 0.34, y0 + 0.1, leafZSS, 0.24, h - 0.5, 0.14, { name: 'DoorStile' });
    box(ctx, steel, x0 + w - 0.58, y0 + 0.1, leafZSS, 0.24, h - 0.5, 0.14, { name: 'DoorStile' });
    box(ctx, steel, x0 + 0.34, y0 + h - 0.62, leafZSS, w - 0.68, 0.24, 0.14, { name: 'DoorTopRail' });
    box(ctx, steel, x0 + 0.34, y0 + h * 0.44, leafZSS, w - 0.68, 0.3, 0.14, { name: 'DoorMidRail' });
    perforatedPanel(ctx, x0 + 0.58, y0 + h * 0.48, leafZSS + 0.02, w - 1.16, h * 0.44, 'mesh', '#C7CED8', '#C7CED8', 0.1);
    perforatedPanel(ctx, x0 + 0.58, y0 + h * 0.2, leafZSS + 0.02, w - 1.16, h * 0.2, 'mesh', '#C7CED8', '#C7CED8', 0.1);
    // Solid kick plate below.
    box(ctx, flatMat(ctx, shadeHex(steelCol, 1.18), 0.45, 0.65), x0 + 0.4, y0 + 0.12, leafZSS + 0.02, w - 0.8, h * 0.14, 0.08, { name: 'KickPlate' });
    leverHandle(ctx, x0 + w - 0.72, y0 + 3.05, leafZSS + 0.16, -1, flatMat(ctx, BRASS_COLOR, 0.32, 0.88));
    doorHinges(ctx, x0 + 0.42, y0 + 0.1, h - 0.6, leafZSS + 0.16, steel);
    box(ctx, flatMat(ctx, STONE_SILL_COLOR, 0.7), x0, y0, zFace - 0.05, w, 0.14, 0.55, { name: 'Threshold' });
    return;
  }

  const isGlass =
    el.kind === 'glass-panel-door' ||
    el.kind === 'french-door' ||
    el.kind === 'balcony-glass-slider' ||
    el.kind === 'glass-pivot-door' ||
    el.style === 'glass-slider';
  const leafColor =
    el.color && el.color !== '#FFFFFF' ? el.color : WOOD_COLOR;
  const leaf = isGlass
    ? glassMat(ctx)
    : texturedMat(ctx, 'vwood', leafColor, w, h, 0.65);
  const frame = flatMat(ctx, shadeHex(leafColor, 0.72), 0.6);
  const revealMat = flatMat(ctx, '#D9CFBB', 0.95); // v17.21 pale interior reveal, not dark slate

  // Holed: leaf recessed into the real opening (through cladding too),
  // frame on the surface face.
  const holed = isHoled(ctx, el);
  const Z = F;
  // Layered faces kept >= 0.06 ft apart — no z-fighting while orbiting.
  const leafZ = holed ? D - 0.55 : F + 0.16;
  if (isGlass && fenestraOn(ctx) && !hasCurtainOverlay(ctx, el)) {
    // Stage 10: fenestra pane is the glazed leaf (room + sheer behind
    // glass, one draw); frame/stiles/hardware below stay real geometry.
    addFenestra(ctx, el, x0 + 0.3, y0 + 0.1, leafZ + 0.09, w - 0.6, h - 0.42,
      el.curtainStyle ?? 'sheer-drapes');
  } else {
    if (isGlass) {
      const folds = Math.max(6, Math.round(w / 0.45));
      for (let i = 0; i < folds; i++) box(ctx, flatMat(ctx, i % 2 ? '#DDD3BE' : '#EFE7D6', 0.95), x0 + 0.36 + ((w - 0.72) * i) / folds, y0 + 0.16, leafZ - 0.22, ((w - 0.72) / folds) * 0.9, h - 0.6, 0.04, { cast: false, name: 'SliderCurtain' });
    }
    // Leaf: real 40mm+ thickness, inset inside the frame like a vendor door.
    box(ctx, leaf, x0 + 0.3, y0 + 0.1, leafZ, w - 0.6, h - 0.42, 0.17, { name: 'Leaf' });
  }
  // Frame bars clamped inside the element box (2D frame is inside the box).
  const fw = 0.3;
  box(ctx, frame, x0, y0 + h - fw, Z + 0.04, w, fw, 0.3, { name: 'Frame' });
  box(ctx, frame, x0, y0, Z + 0.04, fw, h, 0.3, { name: 'Frame' });
  box(ctx, frame, x0 + w - fw, y0, Z + 0.04, fw, h, 0.3, { name: 'Frame' });
  // Jamb returns: depth from wall face back to the recessed leaf.
  if (holed) {
    const jambMat = flatMat(ctx, shadeHex(leafColor, 0.8), 0.65);
    box(ctx, jambMat, x0 + 0.3, y0, leafZ, 0.08, h - 0.3, Math.max(0.1, Z - leafZ), { cast: false, name: 'JambReturn' });
    box(ctx, jambMat, x0 + w - 0.38, y0, leafZ, 0.08, h - 0.3, Math.max(0.1, Z - leafZ), { cast: false, name: 'JambReturn' });
    box(ctx, jambMat, x0 + 0.3, y0 + h - 0.38, leafZ, w - 0.6, 0.08, Math.max(0.1, Z - leafZ), { cast: false, name: 'HeadReturn' });
  }
  // Stone threshold at the base, inside box width.
  box(ctx, flatMat(ctx, STONE_SILL_COLOR, 0.7), x0, y0, Z - 0.05, w, 0.14, 0.55, { name: 'Threshold' });
  if (el.kind === 'louvered-door') {
    // Full-height angled louvre slats + lock mid-rail (2D).
    const slatMat = flatMat(ctx, shadeHex(leafColor, 0.85), 0.65);
    for (let sy = y0 + 0.55; sy < y0 + h - 0.45; sy += 0.42) {
      if (Math.abs(sy - (y0 + h * 0.46)) < 0.3) continue;
      const slat = box(ctx, slatMat, x0 + 0.32, sy, leafZ + 0.16, w - 0.64, 0.07, 0.3, {
        cast: false,
        name: 'DoorLouver',
      });
      slat.rotation.x = -0.6;
    }
    box(ctx, frame, x0 + 0.14, y0 + h * 0.44, leafZ + 0.14, w - 0.28, 0.34, 0.1, {
      cast: false,
      name: 'LockRail',
    });
  } else if (el.kind === 'dutch-door') {
    // Split leaf: 2x2 glazed upper half, panelled lower, bold mid-rail.
    const midY = y0 + h * 0.52;
    box(ctx, glassMat(ctx), x0 + 0.34, midY + 0.34, leafZ + 0.16, w - 0.68, h - (midY - y0) - 0.72, 0.06, {
      cast: false,
      name: 'DutchGlass',
    });
    box(ctx, frame, x0 + w / 2 - 0.05, midY + 0.3, leafZ + 0.2, 0.1, h - (midY - y0) - 0.64, 0.06, { cast: false, name: 'DutchMuntin' });
    box(ctx, frame, x0 + 0.3, midY + (h - (midY - y0)) / 2, leafZ + 0.2, w - 0.6, 0.1, 0.06, { cast: false, name: 'DutchMuntin' });
    box(ctx, frame, x0 + 0.1, midY, leafZ + 0.12, w - 0.2, 0.3, 0.16, { name: 'DutchMidRail' });
    raisedPanel(ctx, leafColor, x0 + 0.5, y0 + 0.5, leafZ + 0.18, w - 1.0, midY - y0 - 1.05);
  } else if (el.kind === 'flush-grooved-door') {
    // 4 horizontal decorative grooves + slim vertical pull.
    const groove = flatMat(ctx, shadeHex(leafColor, 0.55), 0.7);
    for (let i = 1; i <= 4; i++) {
      box(ctx, groove, x0 + 0.24, y0 + (h * i) / 5, leafZ + 0.15, w - 0.48, 0.07, 0.05, {
        cast: false,
        name: 'Groove',
      });
    }
    box(ctx, flatMat(ctx, BRASS_COLOR, 0.35, 0.85), x0 + w - 0.55, y0 + h * 0.36, leafZ + 0.24, 0.09, h * 0.3, 0.09, {
      cast: false,
      name: 'PullHandle',
    });
  } else if (el.kind === 'six-panel-door') {
    // Classic 2x3 raised panels.
    const rows: [number, number][] = [
      [0.72, 0.2],
      [0.36, 0.3],
      [0.08, 0.2],
    ];
    for (const [ry, rh] of rows) {
      for (const cx of [0.14, 0.54]) {
        raisedPanel(ctx, leafColor, x0 + w * cx, y0 + h * ry, leafZ + 0.18, w * 0.32, h * rh);
      }
    }
  } else if (el.kind === 'vision-slit-door') {
    // Narrow vertical glazed slit + slim pull.
    box(ctx, glassMat(ctx), x0 + w * 0.62, y0 + h * 0.18, leafZ + 0.16, w * 0.16, h * 0.64, 0.06, {
      cast: false,
      name: 'VisionSlit',
    });
    box(ctx, frame, x0 + w * 0.62 - 0.07, y0 + h * 0.18 - 0.07, leafZ + 0.14, w * 0.16 + 0.14, 0.07, 0.05, { cast: false });
    box(ctx, frame, x0 + w * 0.62 - 0.07, y0 + h * 0.82, leafZ + 0.14, w * 0.16 + 0.14, 0.07, 0.05, { cast: false });
    box(ctx, flatMat(ctx, BRASS_COLOR, 0.35, 0.85), x0 + w * 0.86, y0 + h * 0.36, leafZ + 0.24, 0.09, h * 0.28, 0.09, {
      cast: false,
      name: 'PullHandle',
    });
  } else if (el.kind === 'royal-teak-door' || el.kind === 'carved-teak-door') {
    // Stepped architrave + carved medallion diamond + raised panels.
    const arch = flatMat(ctx, shadeHex(leafColor, 0.78), 0.6);
    // Stepped architrave inside the box (2D surround is inside the element).
    box(ctx, arch, x0, y0, Z + 0.06, 0.34, h, 0.36, { name: 'Architrave' });
    box(ctx, arch, x0 + w - 0.34, y0, Z + 0.06, 0.34, h, 0.36, { name: 'Architrave' });
    box(ctx, arch, x0, y0 + h - 0.34, Z + 0.06, w, 0.34, 0.36, { name: 'Architrave' });
    box(ctx, flatMat(ctx, shadeHex(leafColor, 0.62), 0.6), x0 + 0.34, y0, Z + 0.1, 0.12, h - 0.34, 0.3, { cast: false, name: 'ArchitraveStep' });
    box(ctx, flatMat(ctx, shadeHex(leafColor, 0.62), 0.6), x0 + w - 0.46, y0, Z + 0.1, 0.12, h - 0.34, 0.3, { cast: false, name: 'ArchitraveStep' });
    raisedPanel(ctx, leafColor, x0 + 0.62, y0 + h * 0.56, leafZ + 0.18, w - 1.24, h * 0.32);
    raisedPanel(ctx, leafColor, x0 + 0.62, y0 + 0.5, leafZ + 0.18, w - 1.24, h * 0.3);
    const diamond = new THREE.Shape();
    const dw = Math.min(w * 0.3, 1.1);
    diamond.moveTo(0, dw);
    diamond.lineTo(dw * 0.72, 0);
    diamond.lineTo(0, -dw);
    diamond.lineTo(-dw * 0.72, 0);
    diamond.closePath();
    extrudeShape(ctx, flatMat(ctx, BRASS_COLOR, 0.4, 0.7), diamond, x0 + w / 2, y0 + h * 0.74, leafZ + 0.22, 0.07, 'Medallion');
    pullHandle(ctx, x0 + w - 0.72, y0 + h * 0.3, leafZ + 0.2, h * 0.34, flatMat(ctx, BRASS_COLOR, 0.32, 0.88));
  } else if (el.kind === 'glass-panel-door') {
    // Framed glazed leaf: stiles/rails, glass upper, solid kick panel below.
    glazedLeafFrame(ctx, frame, x0 + 0.3, y0 + 0.1, leafZ + 0.02, w - 0.6, h - 0.42, { midRailY: h * 0.32, kickH: h * 0.32 });
    raisedPanel(ctx, leafColor, x0 + 0.72, y0 + 0.42, leafZ + 0.2, w - 1.44, h * 0.2);
  } else if (el.kind === 'french-door') {
    // Two framed full-height glazed leaves with muntin grid.
    const leafW = (w - 0.6) / 2;
    glazedLeafFrame(ctx, frame, x0 + 0.3, y0 + 0.1, leafZ + 0.02, leafW, h - 0.42, { kickH: 0.85 });
    glazedLeafFrame(ctx, frame, x0 + 0.3 + leafW, y0 + 0.1, leafZ + 0.02, leafW, h - 0.42, { kickH: 0.85 });
    for (let ty = y0 + h * 0.28; ty < y0 + h - 0.55; ty += h * 0.22) {
      box(ctx, frame, x0 + 0.62, ty, leafZ + 0.2, w - 1.24, 0.09, 0.06, {
        cast: false,
        name: 'FrenchMuntin',
      });
    }
    box(ctx, frame, x0 + w / 2 - 0.09, y0 + 0.1, leafZ + 0.16, 0.18, h - 0.42, 0.1, {
      cast: false,
      name: 'MeetingStile',
    });
  } else if (el.kind === 'balcony-glass-slider' || el.style === 'glass-slider') {
    // Multi-track channels + overlapping panel stiles.
    const track = flatMat(ctx, '#94A3B8', 0.45, 0.6);
    box(ctx, track, x0 + 0.06, y0 + h - 0.4, leafZ + 0.14, w - 0.12, 0.14, 0.4, { cast: false, name: 'TopTrack' });
    box(ctx, track, x0 + 0.06, y0 + 0.26, leafZ + 0.14, w - 0.12, 0.14, 0.4, { cast: false, name: 'BottomTrack' });
    const divisions = el.divisions ?? getDefaultDivisions(el.kind, el.style) ?? 3;
    for (let i = 1; i < divisions; i++) {
      const mx = x0 + (w * i) / divisions;
      box(ctx, frame, mx - 0.07, y0 + 0.36, leafZ + 0.2 + (i % 2) * 0.09, 0.14, h - 0.72, 0.08, {
        cast: false,
        name: 'SliderStile',
      });
    }
  } else if (el.kind === 'pivot-door' || el.kind === 'glass-pivot-door' || el.style === 'pivot') {
    // Offset pivot axis pins + vertical groove + long pull.
    const pivotX = x0 + w * 0.22;
    const pin = flatMat(ctx, METAL_COLOR, 0.4, 0.7);
    for (const py of [y0 + 0.18, y0 + h - 0.42]) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 18), pin);
      disc.rotation.x = Math.PI / 2;
      disc.position.set(pivotX, py, leafZ + 0.22);
      disc.name = 'PivotPin';
      addObj(ctx, disc);
    }
    box(ctx, flatMat(ctx, shadeHex(leafColor, 0.6), 0.7), pivotX - 0.035, y0 + 0.3, leafZ + 0.16, 0.07, h - 0.6, 0.05, {
      cast: false,
      name: 'PivotGroove',
    });
    if (el.kind === 'glass-pivot-door') {
      glazedLeafFrame(ctx, frame, x0 + 0.3, y0 + 0.1, leafZ + 0.02, w - 0.6, h - 0.42, { kickH: 0.7 });
    } else {
      raisedPanel(ctx, leafColor, pivotX + 0.45, y0 + h * 0.54, leafZ + 0.18, w - (pivotX - x0) - 1.15, h * 0.34);
      raisedPanel(ctx, leafColor, pivotX + 0.45, y0 + 0.5, leafZ + 0.18, w - (pivotX - x0) - 1.15, h * 0.34);
    }
    box(ctx, flatMat(ctx, BRASS_COLOR, 0.35, 0.85), x0 + w - 0.55, y0 + h * 0.32, leafZ + 0.26, 0.09, h * 0.36, 0.09, {
      cast: false,
      name: 'PullHandle',
    });
  } else if (!isGlass) {
    // Raised-and-fielded panels per leaf, meeting stile on double doors.
    const divisions = el.divisions ?? getDefaultDivisions(el.kind, el.style) ?? 1;
    const pw = (w - 0.6) / Math.max(1, divisions);
    for (let i = 0; i < divisions; i++) {
      const lx = x0 + 0.3 + i * pw;
      raisedPanel(ctx, leafColor, lx + 0.3, y0 + h * 0.52, leafZ + 0.18, pw - 0.6, h * 0.36);
      raisedPanel(ctx, leafColor, lx + 0.3, y0 + 0.5, leafZ + 0.18, pw - 0.6, h * 0.32);
      if (i > 0) {
        box(ctx, frame, lx - 0.07, y0 + 0.1, leafZ + 0.14, 0.14, h - 0.42, 0.08, { cast: false, name: 'MeetingStile' });
      }
    }
  } else {
    const mullion = flatMat(ctx, MULLION_COLOR, 0.5, 0.4);
    const divisions = el.divisions ?? 2;
    for (let i = 1; i < divisions; i++) {
      const mx = x0 + (w * i) / divisions;
      box(ctx, mullion, mx - 0.06, y0 + 0.1, leafZ + 0.18, 0.12, h - 0.2, 0.07, { cast: false, name: 'Mullion' });
    }
  }
  // Hardware: lever handles (single/double), pull handles on main doors,
  // butt hinges on the hinge edge(s). Sliders/pivots keep their own pulls.
  const brass = flatMat(ctx, BRASS_COLOR, 0.32, 0.88);
  const divisions = el.divisions ?? getDefaultDivisions(el.kind, el.style) ?? 1;
  const hasOwnPull =
    el.kind === 'flush-grooved-door' || el.kind === 'vision-slit-door' ||
    el.kind === 'royal-teak-door' || el.kind === 'carved-teak-door' ||
    el.kind === 'pivot-door' || el.kind === 'glass-pivot-door' || el.style === 'pivot';
  if (!hasOwnPull) {
    if (divisions >= 2 && el.kind !== 'balcony-glass-slider' && el.style !== 'glass-slider') {
      leverHandle(ctx, x0 + w / 2 - 0.42, y0 + 3.05, leafZ + 0.2, -1, brass);
      leverHandle(ctx, x0 + w / 2 + 0.42, y0 + 3.05, leafZ + 0.2, 1, brass);
    } else if (el.kind === 'balcony-glass-slider' || el.style === 'glass-slider') {
      // Recessed slider pull on the meeting stile.
      box(ctx, brass, x0 + w / 2 - 0.08, y0 + 2.7, leafZ + 0.3, 0.16, 0.85, 0.07, { cast: false, name: 'SliderPull' });
    } else {
      leverHandle(ctx, x0 + w - 0.72, y0 + 3.05, leafZ + 0.2, -1, brass);
    }
  }
  const hinged =
    el.kind !== 'balcony-glass-slider' && el.style !== 'glass-slider' &&
    el.kind !== 'pivot-door' && el.kind !== 'glass-pivot-door' && el.style !== 'pivot';
  if (hinged) {
    doorHinges(ctx, x0 + 0.38, y0 + 0.1, h - 0.55, leafZ + 0.2, brass);
    if (divisions >= 2) doorHinges(ctx, x0 + w - 0.38, y0 + 0.1, h - 0.55, leafZ + 0.2, brass);
  }
  // Steps at ground-floor doors.
  if (y0 < 3 || el.kind === 'door-with-steps') {
    const stepMat = flatMat(ctx, STONE_SILL_COLOR, 0.8);
    box(ctx, stepMat, x0, -0.5, D, w, 0.5, 1.4, { cast: false, name: 'Step' });
    box(ctx, stepMat, x0, 0, D, w, 0.5, 0.9, { name: 'Step' });
  }
}

function buildBalcony(ctx: BuildCtx, el: FacadeElement): void {
  const D = faceZFor(ctx, el);
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const isJuliet = el.kind === 'juliet-balcony';
  const isRecessed = el.kind === 'recessed-balcony' || el.kind === 'tpl-balcony-recessed-niche';
  const depth = el.projectionInches !== undefined ? Math.max(0.2, el.projectionInches / 12) : isJuliet ? 0.9 : isRecessed ? 0.15 : 3; // push-pull or 36" projection
  const wallColor = floorColorAt(ctx, y0 + 0.5);
  const slabMat = flatMat(ctx, SLAB_COLOR, 0.6);
  const frontWallMat = wallMat(ctx, wallColor === '#FFFFFF' ? '#EFE7D8' : wallColor, floorFinishAt(ctx, y0 + 0.5), w, 1, floorMaterialAt(ctx, y0 + 0.5));
  const metal = flatMat(ctx, METAL_COLOR, 0.4, 0.7);
  const glass = railingGlassMat(ctx);
  const railing =
    el.kind === 'terrace-balcony' || el.kind === 'tpl-balcony-terrace-swing'
      ? 'parapet-wall'
      : el.kind === 'jaali-front-balcony' || el.kind === 'tpl-balcony-jaali-privacy'
        ? 'jaali'
        : (el.railingStyle ?? (el.kind === 'tpl-balcony-ms-rail' ? 'ms-steel' : 'glass'));
  const railTop = Math.min(y0 + 3.5, y0 + h - 0.4);
  // Recessed loggia: railing sits inset at the loggia back, not on the
  // facade plane. Juliet: shallow guard only.
  const frontZ = isRecessed ? D - 2.4 : D + depth;
  // Front glass/wall width: privacy screen and AC ledge occupy the right
  // portion, so the glass front stops where they begin (2D).
  const frontW = el.kind === 'privacy-screen-balcony' ? w * 0.7 : el.kind === 'ac-ledge-balcony' ? w * 0.68 : w;
  const suppressStraightFront = el.kind === 'curved-balcony' || el.kind === 'bay-balcony' || el.kind === 'tpl-balcony-curved';

  // Projecting floor slab (with a visible edge / fascia).
  if (!isRecessed && !isJuliet) {
    box(ctx, slabMat, x0, y0, D, w, 0.5, depth, { name: 'Slab' });
    box(ctx, flatMat(ctx, shadeHex(SLAB_COLOR, 0.88), 0.65), x0, y0, D + depth - 0.35, w, 0.5, 0.35, { name: 'SlabFascia' });
    box(ctx, flatMat(ctx, '#CBD5E1', 0.6), x0 - 0.03, y0 + 0.42, D + depth - 0.06, w + 0.06, 0.08, 0.1, { cast: false, name: 'SlabEdgeTrim' });
    // Tiled balcony floor finish, front drip groove and rain spout.
    box(ctx, texturedMat(ctx, 'tile', '#D8D5CE', w, depth, 0.8), x0 + 0.06, y0 + 0.5, D + 0.06, w - 0.12, 0.045, depth - 0.12, { cast: false, name: 'BalconyFloorTiles' });
    box(ctx, flatMat(ctx, '#94A3B8', 0.85), x0 + 0.1, y0 + 0.08, D + depth - 0.02, w - 0.2, 0.06, 0.05, { cast: false, name: 'SlabDripGroove' });
    cylinder(ctx, flatMat(ctx, '#E8E4DA', 0.6), x0 + w - 0.45, y0 - 0.55, D + depth - 0.28, 0.09, 0.09, 0.6, 10, { cast: false, name: 'RainSpout' });
  }

  const railBase = y0 + 0.5;
  if (el.kind === 'tpl-balcony-niche-bar' || el.kind === 'tpl-balcony-t-post-glass') {
    buildBossGrammar(ctx, { ...el, kind: el.kind === 'tpl-balcony-niche-bar' ? 'niche-bar-parapet' : 't-post-glass-rail' },
      { x0, y0: railBase, w, h: railTop - railBase, z: frontZ - 0.72 });
  } else if (el.kind === 'tpl-balcony-navy-groove') {
    box(ctx, frontWallMat, x0, railBase, frontZ - 0.4, w, 1, 0.4, { name: 'FrontWall' });
    box(ctx, glass, x0 + 0.12, railBase + 1.12, frontZ - 0.14, w - 0.24, railTop - railBase - 1.22, 0.07, { cast: false, name: 'GlassRailing' });
    for (const f of [0.25, 0.5, 0.75]) {
      box(ctx, flatMat(ctx, '#F4EFE4', 0.8), x0 + w * f - 0.17, railBase, frontZ - 0.42, 0.34, railTop - railBase, 0.46, { name: 'TripleBarPillar' });
    }
    box(ctx, metal, x0, railTop - 0.1, frontZ - 0.18, w, 0.09, 0.12, { name: 'Handrail' });
  } else if (railing === 'parapet-wall') {
    // Solid wall all the way up (no glass).
    box(ctx, frontWallMat, x0, railBase, frontZ - 0.4, w, railTop - railBase, 0.4, { name: 'FrontWall' });
    box(ctx, slabMat, x0 - 0.05, railTop, frontZ - 0.5, w + 0.1, 0.22, 0.6, { name: 'Coping' });
  } else if (railing === 'ss') {
    // SS style (2D): 1-ft front wall + 4 horizontal stainless pipes + posts.
    box(ctx, frontWallMat, x0, railBase, frontZ - 0.4, frontW, 1, 0.4, { name: 'FrontWall' });
    const ssMat = flatMat(ctx, '#B9C2CC', 0.32, 0.85);
    for (let px = x0; px <= x0 + frontW + 0.01; px += 3.4) {
      const cx = Math.min(px, x0 + frontW);
      cylinder(ctx, ssMat, cx, railBase + 1, frontZ - 0.2, 0.09, 0.09, railTop - railBase - 1, 12, { name: 'SsPost' });
    }
    for (let i = 1; i <= 4; i++) {
      const ry = railBase + 1 + ((railTop - railBase - 1) * i) / 4.6;
      const pipe = cylinder(ctx, ssMat, x0 + frontW / 2, ry - 0.05, frontZ - 0.2, 0.055, 0.055, frontW - 0.1, 10, { cast: false, name: 'SsPipe' });
      pipe.rotation.z = Math.PI / 2;
    }
    box(ctx, ssMat, x0, railTop - 0.12, frontZ - 0.28, frontW, 0.12, 0.16, { name: 'Handrail' });
  } else if (railing === 'ms-steel') {
    // Solid 1-ft front wall + steel bars above it.
    box(ctx, frontWallMat, x0, railBase, frontZ - 0.4, w, 1, 0.4, { name: 'FrontWall' });
    for (let bx = x0 + 0.3; bx < x0 + w - 0.15; bx += 0.55) {
      box(ctx, metal, bx, railBase + 1, frontZ - 0.28, 0.09, railTop - railBase - 1.15, 0.09, { cast: false, name: 'Bar' });
    }
    box(ctx, metal, x0, railTop - 0.28, frontZ - 0.32, w, 0.14, 0.14, { name: 'Handrail' });
    box(ctx, metal, x0, railBase + 1.7, frontZ - 0.3, w, 0.1, 0.1, { cast: false, name: 'MidRail' });
  } else if (railing === 'jaali') {
    // Full-height framed CNC jaali front in bays, slab to handrail (2D).
    const bays = Math.max(3, Math.min(5, Math.round(w / 3)));
    for (let b = 0; b < bays; b++) {
      const bx = x0 + (w * b) / bays;
      perforatedPanel(ctx, bx + 0.12, railBase + 0.1, frontZ - 0.3, w / bays - 0.24, railTop - railBase - 0.24, 'diamond', customColor(el, '#EDEDEA'), customColor(el, '#EDEDEA'), 0.22);
      box(ctx, metal, bx, railBase, frontZ - 0.32, 0.16, railTop - railBase, 0.26, { name: 'JaaliBayPost' });
    }
    box(ctx, metal, x0 + w - 0.16, railBase, frontZ - 0.32, 0.16, railTop - railBase, 0.26, { name: 'JaaliBayPost' });
    box(ctx, metal, x0, railTop - 0.12, frontZ - 0.28, w, 0.14, 0.24, { name: 'Handrail' });
    box(ctx, metal, x0, railBase, frontZ - 0.28, w, 0.12, 0.24, { name: 'BottomRail' });
  } else if (isJuliet) {
    // Juliet (2D): flush French doors + shallow glass guard with picket
    // balusters over a sill. No slab, no solid front wall.
    box(ctx, slabMat, x0 - 0.05, y0 + 0.1, D, w + 0.1, 0.28, 0.62, { name: 'JulietSill' });
    box(ctx, glass, x0 + 0.12, y0 + 0.42, D + 0.42, w - 0.24, railTop - y0 - 0.55, 0.06, { cast: false, name: 'JulietGlassGuard' });
    for (let bx = x0 + 0.35; bx < x0 + w - 0.2; bx += 0.52) {
      box(ctx, metal, bx, y0 + 0.42, D + 0.52, 0.07, railTop - y0 - 0.6, 0.07, { cast: false, name: 'JulietPicket' });
    }
    box(ctx, metal, x0, railTop - 0.12, D + 0.38, w, 0.1, 0.16, { name: 'Handrail' });
  } else if (el.kind === 'cantilever-balcony') {
    // Cantilever (2D): frameless glass on spigots, no solid front wall,
    // no posts, no under-slab brackets.
    box(ctx, glass, x0 + 0.12, railBase + 0.18, frontZ - 0.14, w - 0.24, railTop - railBase - 0.3, 0.07, { cast: false, name: 'FramelessGlass' });
    const spigotMat = flatMat(ctx, '#B9C2CC', 0.3, 0.85);
    for (let px = x0 + 0.8; px < x0 + w - 0.4; px += 2.2) {
      box(ctx, spigotMat, px - 0.16, railBase, frontZ - 0.3, 0.32, 0.5, 0.34, { name: 'GlassSpigot' });
    }
    box(ctx, spigotMat, x0, railTop - 0.1, frontZ - 0.18, w, 0.09, 0.12, { name: 'Handrail' });
    box(ctx, glass, x0 + 0.04, railBase + 0.18, D + 0.1, 0.07, railTop - railBase - 0.3, depth - 0.25, { cast: false, name: 'GlassSidePanel' });
    box(ctx, glass, x0 + w - 0.11, railBase + 0.18, D + 0.1, 0.07, railTop - railBase - 0.3, depth - 0.25, { cast: false, name: 'GlassSidePanel' });
  } else if (suppressStraightFront) {
    // Curved / bay balcony: the bowed/angled front is built in the variant
    // dressing below; no straight glass front behind it.
  } else {
    // Zeeshan's balcony rule: solid 1-ft front wall + clear glass above.
    box(ctx, frontWallMat, x0, railBase, frontZ - 0.4, frontW, 1, 0.4, { name: 'FrontWall' });
    // Stone coping strip on top of the 1-ft solid wall (2D cream band).
    box(ctx, slabMat, x0 - 0.04, railBase + 1, frontZ - 0.46, frontW + 0.08, 0.12, 0.52, { name: 'FrontWallCoping' });
    box(ctx, glass, x0 + 0.12, railBase + 1.12, frontZ - 0.14, frontW - 0.24, railTop - railBase - 1.22, 0.07, { cast: false, name: 'GlassRailing' });
    // Silicone glass panel joints aligned with posts + bottom U-channel.
    box(ctx, metal, x0 + 0.08, railBase + 1.1, frontZ - 0.2, frontW - 0.16, 0.12, 0.18, { cast: false, name: 'GlassBottomChannel' });
    for (let px = x0 + 3.2; px < x0 + frontW - 0.2; px += 3.2) {
      box(ctx, flatMat(ctx, '#E8EEF4', 0.6), px - 0.035, railBase + 1.14, frontZ - 0.16, 0.07, railTop - railBase - 1.26, 0.1, { cast: false, name: 'GlassSiliconeJoint' });
    }
    // Coping joints on the 1-ft front wall.
    for (let px = x0 + 3; px < x0 + frontW - 0.5; px += 3) {
      box(ctx, flatMat(ctx, '#94A3B8', 0.85), px - 0.03, railBase + 1, frontZ + 0.06, 0.06, 0.12, 0.04, { cast: false, name: 'CopingJoint' });
    }
    // Slim posts + handrail (2D shows near-invisible glass framing).
    for (let px = x0; px <= x0 + frontW + 0.01; px += 3.2) {
      box(ctx, metal, Math.min(px, x0 + frontW) - 0.04, railBase + 1.12, frontZ - 0.16, 0.08, railTop - railBase - 1.17, 0.08, { name: 'Post' });
    }
    box(ctx, metal, x0, railTop - 0.1, frontZ - 0.18, frontW, 0.09, 0.12, { name: 'Handrail' });
    // Stainless glass clamps along the bottom channel (vendor fitting).
    const clampMat = flatMat(ctx, '#B9C2CC', 0.28, 0.9);
    for (let px = x0 + 0.8; px < x0 + frontW - 0.4; px += 2.4) {
      box(ctx, clampMat, px, railBase + 1.14, frontZ - 0.2, 0.34, 0.3, 0.16, { cast: false, name: 'GlassClamp' });
    }
    // Glass side panels so the balcony reads as a box from the side.
    if (!isJuliet && depth > 0.6) {
      box(ctx, glass, x0 + 0.04, railBase + 1, D + 0.1, 0.07, railTop - railBase - 1.1, depth - 0.25, { cast: false, name: 'GlassSidePanel' });
      box(ctx, glass, x0 + w - 0.11, railBase + 1, D + 0.1, 0.07, railTop - railBase - 1.1, depth - 0.25, { cast: false, name: 'GlassSidePanel' });
      box(ctx, metal, x0, railTop - 0.14, D + 0.1, 0.16, 0.13, depth - 0.1, { name: 'SideHandrail' });
      box(ctx, metal, x0 + w - 0.16, railTop - 0.14, D + 0.1, 0.16, 0.13, depth - 0.1, { name: 'SideHandrail' });
      // Solid 1-ft side walls under side glass (front wall wraps the box).
      box(ctx, frontWallMat, x0, railBase, D + 0.06, 0.34, 1, depth - 0.12, { name: 'SideFrontWall' });
      box(ctx, frontWallMat, x0 + w - 0.34, railBase, D + 0.06, 0.34, 1, depth - 0.12, { name: 'SideFrontWall' });
      box(ctx, slabMat, x0 - 0.03, railBase + 1, D + 0.03, 0.42, 0.12, depth - 0.06, { name: 'SideWallCoping' });
      box(ctx, slabMat, x0 + w - 0.39, railBase + 1, D + 0.03, 0.42, 0.12, depth - 0.06, { name: 'SideWallCoping' });
    }
  }

  // Planter edge / pergola top variants.
  if (el.kind === 'planter-edge-balcony' || el.kind === 'tpl-balcony-planter') {
    box(ctx, texturedMat(ctx, 'terracotta', '#B55D45', w, 1, 0.9), x0, railBase + 0.55, frontZ - 0.55, w, 0.9, 0.95, { name: 'PlanterTrough' });
    const leaf = flatMat(ctx, '#5C8A46', 0.95);
    for (let px = x0 + 0.7; px < x0 + w - 0.3; px += 1.4) {
      sphere(ctx, leaf, px, railBase + 1.65, frontZ - 0.1, 0.55);
    }
  }
  if (el.kind === 'pergola-top-balcony' || el.kind === 'pergola-planter-balcony' || el.kind === 'tpl-balcony-pergola' || el.kind === 'tpl-balcony-terrace-swing') {
    const wood = texturedMat(ctx, 'wood', WOOD_COLOR, w, 0.5, 0.7);
    const topY = y0 + h - 0.4;
    for (const px of [x0 + 0.2, x0 + w - 0.2]) {
      box(ctx, wood, px - 0.12, railBase, frontZ - 0.25, 0.24, topY - railBase, 0.24);
    }
    for (let sx = x0; sx < x0 + w; sx += 1.1) {
      box(ctx, wood, sx, topY, D + 0.1, 0.5, 0.25, depth + 0.2);
    }
    box(ctx, wood, x0, topY + 0.25, frontZ - 0.25, w, 0.22, 0.3);
  }
// --- Balcony kind variants (2D-faithful dressing) ---
  const leafMatB = flatMat(ctx, '#5C8A46', 0.95);
  if (el.kind === 'curved-balcony' || el.kind === 'tpl-balcony-curved') {
    // Bowed front: curved glass + curved handrail segments over the slab edge.
    const seg = 9;
    for (let i = 0; i < seg; i++) {
      const t0 = i / seg;
      const t1 = (i + 1) / seg;
      const bow = (t: number) => Math.sin(t * Math.PI) * 0.85;
      const gx0 = x0 + w * t0;
      const gx1 = x0 + w * t1;
      const gz0 = frontZ + bow(t0);
      const gz1 = frontZ + bow(t1);
      const panel = box(ctx, glass, 0, 0, 0, Math.hypot(gx1 - gx0, gz1 - gz0), railTop - railBase - 1.2, 0.06, {
        cast: false,
        name: 'CurvedGlass',
      });
      panel.position.set((gx0 + gx1) / 2, railBase + 1.1 + (railTop - railBase - 1.2) / 2, (gz0 + gz1) / 2);
      panel.rotation.y = -Math.atan2(gz1 - gz0, gx1 - gx0);
      barBetween(ctx, metal, gx0, railTop - 0.06, gx1, railTop - 0.06, gz0, 0.1, 0.1, 'CurvedHandrail');
      const wallSeg = box(ctx, frontWallMat, 0, 0, 0, Math.hypot(gx1 - gx0, gz1 - gz0), 1.1, 0.36, { name: 'CurvedFrontWall' });
      wallSeg.position.set((gx0 + gx1) / 2, railBase + 0.55, (gz0 + gz1) / 2 - 0.18);
      wallSeg.rotation.y = -Math.atan2(gz1 - gz0, gx1 - gx0);
      // Bowed slab fascia segment under the glass line.
      const fascia = box(ctx, slabMat, 0, 0, 0, Math.hypot(gx1 - gx0, gz1 - gz0), 0.5, 0.3, {
        name: 'CurvedSlabEdge',
      });
      fascia.position.set((gx0 + gx1) / 2, y0 + 0.25, (gz0 + gz1) / 2 - 0.1);
      fascia.rotation.y = -Math.atan2(gz1 - gz0, gx1 - gx0);
    }
  }
  if (el.kind === 'corner-balcony' || el.kind === 'glass-corner-balcony') {
    // L-wrapping return toward the FRONT corner: +x on Front/Left,
    // -x on Right (outside-v2), so it never wraps the rear corner.
    const dir = ctx.side === 'right' ? -1 : 1;
    const retD = Math.min(6, depth + 3);
    const slabX = dir > 0 ? x0 + w - 0.4 : x0 - 2.8;
    const glassX = dir > 0 ? x0 + w + 2.55 : x0 - 2.62;
    const postX = dir > 0 ? x0 + w - 0.08 : x0 - 0.1;
    box(ctx, slabMat, slabX, y0, D - retD + depth, 3.2, 0.5, retD, { name: 'CornerReturnSlab' });
    box(ctx, glass, glassX, railBase + 1.1, D - retD + depth + 0.15, 0.07, railTop - railBase - 1.2, retD - 0.3, {
      cast: false,
      name: 'CornerReturnGlass',
    });
    box(ctx, metal, glassX - 0.05, railTop - 0.12, D - retD + depth + 0.1, 0.14, 0.12, retD - 0.2, { name: 'CornerReturnRail' });
    box(ctx, metal, postX, railBase, frontZ - 0.2, 0.18, railTop - railBase, 0.18, { name: 'CornerPost' });
    box(ctx, frontWallMat, slabX, railBase, D - retD + depth, 3.2, 1, 0.4, { name: 'CornerReturnWall' });
  }
  if (el.kind === 'privacy-screen-balcony') {
    // Full-height CNC jaali privacy screen on the right ~30%.
    const sw = w * 0.3;
    perforatedPanel(ctx, x0 + w - sw, railBase, frontZ - 0.32, sw, h - 0.9, 'diamond', customColor(el, '#EDEDEA'), customColor(el, '#EDEDEA'), 0.22);
    box(ctx, metal, x0 + w - sw - 0.06, railBase, frontZ - 0.3, 0.14, h - 0.8, 0.26, { name: 'ScreenPost' });
    box(ctx, metal, x0 + w - sw, railBase + h - 0.92, frontZ - 0.3, sw, 0.14, 0.26, { name: 'ScreenRail' });
  }
  if (el.kind === 'double-height-balcony' || el.kind === 'tpl-balcony-double-height') {
    // Two-storey portal: flanking piers + mid slab band + upper railing.
    const pier = wallMat(ctx, wallColor, floorFinishAt(ctx, y0 + 0.5), 1, h, floorMaterialAt(ctx, y0 + 0.5));
    box(ctx, pier, x0 - 0.55, y0, D, 0.55, h, depth, { name: 'PortalPier' });
    box(ctx, pier, x0 + w, y0, D, 0.55, h, depth, { name: 'PortalPier' });
    box(ctx, slabMat, x0 - 0.55, y0 + h / 2, D, w + 1.1, 0.5, depth, { name: 'MidSlabBand' });
    const upBase = y0 + h / 2 + 0.5;
    box(ctx, frontWallMat, x0, upBase, frontZ - 0.4, w, 1, 0.4, { name: 'UpperFrontWall' });
    box(ctx, glass, x0 + 0.12, upBase + 1.1, frontZ - 0.14, w - 0.24, Math.max(0.6, y0 + h - upBase - 1.5), 0.07, {
      cast: false,
      name: 'UpperGlassRailing',
    });
    box(ctx, metal, x0, y0 + h - 0.42, frontZ - 0.18, w, 0.1, 0.13, { name: 'UpperHandrail' });
    for (let px = x0; px <= x0 + w + 0.01; px += 3.2) {
      box(ctx, metal, Math.min(px, x0 + w) - 0.04, upBase + 1.1, frontZ - 0.16, 0.08, Math.max(0.5, y0 + h - upBase - 1.55), 0.08, { name: 'UpperPost' });
    }
    box(ctx, glass, x0 + 0.04, upBase + 1, D + 0.1, 0.07, Math.max(0.5, y0 + h - upBase - 1.5), depth - 0.25, { cast: false, name: 'UpperGlassSide' });
    box(ctx, glass, x0 + w - 0.11, upBase + 1, D + 0.1, 0.07, Math.max(0.5, y0 + h - upBase - 1.5), depth - 0.25, { cast: false, name: 'UpperGlassSide' });
  }
  if (el.kind === 'bay-balcony') {
    // Angled 3-face bay front: chamfered glass cheeks + centre face proud.
    for (const sideSign of [-1, 1]) {
      const cheek = box(ctx, glass, 0, 0, 0, 2.1, railTop - railBase - 1.2, 0.06, {
        cast: false,
        name: 'BayCheekGlass',
      });
      cheek.position.set(
        x0 + w / 2 + sideSign * (w / 2 - 0.75),
        railBase + 1.1 + (railTop - railBase - 1.2) / 2,
        frontZ + 0.42
      );
      cheek.rotation.y = sideSign * 0.72;
    }
    box(ctx, slabMat, x0 + w * 0.22, y0, frontZ - 0.2, w * 0.56, 0.5, 1.05, { name: 'BaySlabNose' });
    box(ctx, glass, x0 + w * 0.24, railBase + 1.1, frontZ + 0.72, w * 0.52, railTop - railBase - 1.2, 0.07, {
      cast: false,
      name: 'BayFrontGlass',
    });
    // Angled 1-ft front walls under the cheeks + centre, mitered handrail,
    // bay soffit canopy (2D).
    for (const sideSign of [-1, 1]) {
      const cheekWall = box(ctx, frontWallMat, 0, 0, 0, 2.1, 1.1, 0.36, { name: 'BayCheekWall' });
      cheekWall.position.set(x0 + w / 2 + sideSign * (w / 2 - 0.75), railBase + 0.55, frontZ + 0.24);
      cheekWall.rotation.y = sideSign * 0.72;
      const railSeg = box(ctx, metal, 0, 0, 0, 2.1, 0.1, 0.14, { name: 'BayHandrail' });
      railSeg.position.set(x0 + w / 2 + sideSign * (w / 2 - 0.75), railTop - 0.08, frontZ + 0.42);
      railSeg.rotation.y = sideSign * 0.72;
    }
    box(ctx, frontWallMat, x0 + w * 0.24, railBase, frontZ + 0.4, w * 0.52, 1.1, 0.36, { name: 'BayFrontWall' });
    box(ctx, metal, x0 + w * 0.24, railTop - 0.14, frontZ + 0.66, w * 0.52, 0.1, 0.14, { name: 'BayHandrail' });
    box(ctx, slabMat, x0 + w * 0.16, y0 + h - 0.55, D, w * 0.68, 0.45, depth + 0.85, { name: 'BaySoffit' });
  }
  if (el.kind === 'ac-ledge-balcony') {
    // AC ledge on the right ~32%: louvered enclosure + condenser unit.
    const lw = w * 0.32;
    const lx = x0 + w - lw;
    box(ctx, slabMat, lx, railBase, D, lw, 0.32, depth, { name: 'AcLedge' });
    box(ctx, flatMat(ctx, '#D7DBDE', 0.6, 0.2), lx + 0.35, railBase + 0.32, frontZ - 1.7, lw - 0.7, 2.1, 1.15, {
      name: 'AcUnit',
    });
    const acR = 0.62;
    const recess = new THREE.Mesh(
      new THREE.CylinderGeometry(acR, acR, 0.08, 24),
      flatMat(ctx, '#2B3138', 0.9)
    );
    recess.rotation.x = Math.PI / 2;
    recess.position.set(lx + lw / 2, railBase + 1.35, frontZ - 0.5);
    recess.name = 'AcFanRecess';
    addObj(ctx, recess);
    louverPanel(ctx, lx + 0.12, railBase + 0.32, frontZ - 0.42, lw - 0.24, 2.3, '#9AA3AD', 0.18);
  }
  if (el.kind === 'terrace-balcony') {
    // Integrated front planter + end pilasters (solid parapet, no glass).
    box(ctx, texturedMat(ctx, 'terracotta', '#B55D45', w, 1, 0.9), x0 + 0.4, railTop - 1.15, frontZ - 0.12, w - 0.8, 0.95, 0.85, {
      name: 'TerracePlanter',
    });
    for (let px = x0 + 1.1; px < x0 + w - 0.6; px += 1.7) {
      shrub(ctx, px, railTop + 0.28, frontZ + 0.28, 0.62);
    }
    const pier = wallMat(ctx, wallColor, floorFinishAt(ctx, y0 + 0.5), 1, h, floorMaterialAt(ctx, y0 + 0.5));
    box(ctx, pier, x0 - 0.5, y0, D, 0.5, h, depth, { name: 'EndPilaster' });
    box(ctx, pier, x0 + w, y0, D, 0.5, h, depth, { name: 'EndPilaster' });
  }
  if (el.kind === 'recessed-balcony') {
    // Loggia: flanking masonry side walls + ceiling soffit + inset glass.
    const sideWall = wallMat(ctx, wallColor, floorFinishAt(ctx, y0 + 0.5), 1, h, floorMaterialAt(ctx, y0 + 0.5));
    box(ctx, sideWall, x0 - 0.6, y0, D - 3, 0.6, h, 3.15, { name: 'LoggiaSideWall' });
    box(ctx, sideWall, x0 + w, y0, D - 3, 0.6, h, 3.15, { name: 'LoggiaSideWall' });
    box(ctx, slabMat, x0 - 0.6, y0 + h - 0.55, D - 3, w + 1.2, 0.55, 3.15, { name: 'LoggiaSoffit' });
    box(ctx, slabMat, x0 - 0.6, y0, D - 3, w + 1.2, 0.5, 3.15, { name: 'LoggiaSlab' });
  }
  if (el.kind === 'storage-box-balcony') {
    box(ctx, texturedMat(ctx, 'wood', WOOD_COLOR, 3, 1.6, 0.7), x0 + 0.35, railBase, D + 0.35, 3.1, 1.55, 1.5, {
      name: 'StorageBenchBox',
    });
    box(ctx, flatMat(ctx, shadeHex(WOOD_COLOR, 0.8), 0.7), x0 + 0.28, railBase + 1.55, D + 0.28, 3.24, 0.16, 1.64, {
      name: 'StorageLid',
    });
  }
  if (el.kind === 'swing-balcony' || el.kind === 'tpl-balcony-terrace-swing') {
    const seatY = railBase + 1.55;
    const seatX = x0 + w / 2;
    box(ctx, texturedMat(ctx, 'wood', WOOD_COLOR, 3.4, 0.4, 0.7), seatX - 1.7, seatY, D + depth / 2 - 0.55, 3.4, 0.22, 1.1, {
      name: 'SwingSeat',
    });
    box(ctx, texturedMat(ctx, 'wood', WOOD_COLOR, 3.4, 1.2, 0.7), seatX - 1.7, seatY + 0.22, D + depth / 2 - 0.72, 3.4, 1.15, 0.16, {
      name: 'SwingBack',
    });
    const chain = flatMat(ctx, METAL_COLOR, 0.4, 0.7);
    for (const cx of [seatX - 1.55, seatX + 1.55]) {
      for (const cz of [D + depth / 2 - 0.62, D + depth / 2 + 0.42]) {
        barBetween3D(ctx, chain, cx, seatY + 0.2, cz, cx, y0 + h - 0.35, cz, 0.055, 'SwingChain');
      }
    }
    box(ctx, slabMat, seatX - 1.85, y0 + h - 0.45, D + depth / 2 - 0.85, 3.7, 0.22, 1.55, { name: 'SwingSoffit' });
  }
  if (el.kind === 'bar-counter-balcony') {
    // Ledge counter along the front rail + two high stools.
    box(ctx, texturedMat(ctx, 'wood', WOOD_COLOR, w, 0.4, 0.6), x0 + 0.5, railTop - 0.32, frontZ - 1.05, w - 1, 0.18, 0.95, {
      name: 'BarCounter',
    });
    for (const sx of [x0 + w * 0.34, x0 + w * 0.66]) {
      cylinder(ctx, flatMat(ctx, METAL_COLOR, 0.4, 0.7), sx, railBase, frontZ - 1.75, 0.09, 0.09, 2.15, 10, {
        name: 'StoolLeg',
      });
      cylinder(ctx, texturedMat(ctx, 'wood', WOOD_COLOR, 1, 0.3, 0.65), sx, railBase + 2.15, frontZ - 1.75, 0.52, 0.52, 0.18, 18, {
        name: 'StoolSeat',
      });
    }
  }
  if (el.kind === 'french-door-balcony' || el.kind === 'juliet-balcony') {
    // Full-height French doors on the back wall — ONLY when the user has
    // not placed their own window/door inside this balcony. Otherwise the
    // placed element is the back opening; adding French doors on top of it
    // invents a full-glass window that is not in the 2D design.
    const hasPlacedOpening = (ctx.elements ?? []).some((o) => {
      if (o.id === el.id) return false;
      const cat = ELEMENT_CATEGORY_BY_KIND[o.kind];
      if (cat !== 'windows' && cat !== 'doors') return false;
      return (
        o.xInches < el.xInches + el.widthInches &&
        o.xInches + o.widthInches > el.xInches &&
        o.yInches < el.yInches + el.heightInches &&
        o.yInches + o.heightInches > el.yInches
      );
    });
    if (!hasPlacedOpening) {
    const doorW = Math.min(w * 0.62, 6);
    const dx = x0 + (w - doorW) / 2;
    box(ctx, glassMat(ctx), dx + 0.14, railBase + 0.1, D + 0.04, doorW - 0.28, h - 1.1, 0.06, {
      cast: false,
      name: 'FrenchDoorGlass',
    });
    const dFrame = flatMat(ctx, FRAME_COLOR, 0.55);
    box(ctx, dFrame, dx, railBase, D + 0.02, 0.24, h - 0.7, 0.14, { name: 'FrenchDoorFrame' });
    box(ctx, dFrame, dx + doorW - 0.24, railBase, D + 0.02, 0.24, h - 0.7, 0.14, { name: 'FrenchDoorFrame' });
    box(ctx, dFrame, dx + doorW / 2 - 0.07, railBase, D + 0.04, 0.14, h - 0.7, 0.12, { name: 'MeetingStile' });
    for (let ty = railBase + (h - 0.7) * 0.25; ty < y0 + h - 0.9; ty += (h - 0.7) * 0.25) {
      box(ctx, dFrame, dx + 0.16, ty, D + 0.11, doorW - 0.32, 0.09, 0.05, {
        cast: false,
        name: 'FrenchMuntin',
      });
    }
    for (const fx of [0.25, 0.75]) {
      box(ctx, dFrame, dx + doorW * fx - 0.045, railBase + 0.1, D + 0.11, 0.09, h - 0.9, 0.05, { cast: false, name: 'FrenchMuntinV' });
    }
    for (const fx of [0.06, 0.54]) {
      box(ctx, flatMat(ctx, shadeHex(FRAME_COLOR, 1.12), 0.6), dx + doorW * fx, railBase + 0.14, D + 0.08, doorW * 0.4, 1.15, 0.06, { cast: false, name: 'FrenchKickPanel' });
    }
    }
  }
  if (el.kind === 'hanging-planter-balcony') {
    for (const fx of [0.2, 0.5, 0.8]) {
      const px = x0 + w * fx;
      box(ctx, texturedMat(ctx, 'terracotta', '#B55D45', 1.6, 0.9, 0.9), px - 0.8, railTop - 1.15, frontZ - 0.62, 1.6, 0.85, 0.72, {
        name: 'HangingPlanter',
      });
      shrub(ctx, px, railTop - 0.05, frontZ - 0.28, 0.58);
      barBetween(ctx, metal, px - 0.6, railTop - 0.3, px - 0.6, railTop - 0.02, frontZ - 0.3, 0.05, 0.05, 'Hanger');
      barBetween(ctx, metal, px + 0.6, railTop - 0.3, px + 0.6, railTop - 0.02, frontZ - 0.3, 0.05, 0.05, 'Hanger');
    }
  }
  if (el.kind === 'pergola-planter-balcony') {
    box(ctx, texturedMat(ctx, 'terracotta', '#B55D45', w, 1, 0.9), x0, railBase, frontZ - 1.1, w, 0.9, 1.0, {
      name: 'PlanterEdge',
    });
    for (let px = x0 + 0.8; px < x0 + w - 0.4; px += 1.5) {
      shrub(ctx, px, railBase + 1.2, frontZ - 0.6, 0.55);
    }
  }
  // Cantilever balcony: frameless spigot glass built above; 2D shows no
  // under-slab brackets, so none are invented here.
  // Balcony frame styles (generic balcony): thick / thin / double-layer /
  // recessed opening frame around the bay.
  if (el.kind === 'balcony' && (el.frameStyle ?? 'thick') !== 'thin') {
    const frameMatB = wallMat(ctx, wallColor, floorFinishAt(ctx, y0 + 0.5), 1, h, floorMaterialAt(ctx, y0 + 0.5));
    const ft = (el.frameStyle ?? 'thick') === 'thick' ? 0.62 : 0.4;
    const fz = el.frameStyle === 'recessed' ? D - 0.4 : D;
    box(ctx, frameMatB, x0 - ft, y0, fz, ft, h, 0.7, { name: 'BalconyFrame' });
    box(ctx, frameMatB, x0 + w, y0, fz, ft, h, 0.7, { name: 'BalconyFrame' });
    box(ctx, frameMatB, x0 - ft, y0 + h - ft, fz, w + ft * 2, ft, 0.7, { name: 'BalconyFrame' });
    if (el.frameStyle === 'double-layer') {
      box(ctx, slabMat, x0 - ft - 0.28, y0, fz + 0.1, 0.26, h, 0.5, { name: 'BalconyFrameOuter' });
      box(ctx, slabMat, x0 + w + ft + 0.02, y0, fz + 0.1, 0.26, h, 0.5, { name: 'BalconyFrameOuter' });
      box(ctx, slabMat, x0 - ft - 0.28, y0 + h + 0.02, fz + 0.1, w + ft * 2 + 0.56, 0.26, 0.5, {
        name: 'BalconyFrameOuter',
      });
    }
  }
  if (el.kind === 'tpl-balcony-navy-groove') {
    const grooveMat = libraryWallMaterial(ctx, { materialId: 'plaster-groove-navy', scale: 1, rotationDeg: 0 }, w, h)
      ?? flatMat(ctx, customColor(el, '#16233F'), 0.9);
    box(ctx, grooveMat, x0 + 0.1, railBase, D + 0.03, w - 0.2, h - 0.9, 0.1, { cast: false, name: 'NavyGrooveBackWall' });
  }
  if (el.kind === 'tpl-balcony-ochre-voronoi') {
    box(ctx, flatMat(ctx, customColor(el, '#C9973F'), 0.9), x0 + 0.08, railBase, D + 0.03, w * 0.32, h - 0.9, 0.12, { cast: false, name: 'OchreBackWall' });
    buildBossGrammar(ctx, { ...el, kind: 'voronoi-cnc-jali', color: el.secondaryColor ?? '#F4EFE4', dynamicParams: { density: 3 } },
      { x0: x0 + w * 0.68, y0: railBase, w: w * 0.3, h: h - 0.9, z: D + depth - 0.55 });
  }
  if (el.kind === 'tpl-balcony-twin-arch') {
    buildBossGrammar(ctx, { ...el, kind: 'scalloped-twin-arch-fascia' },
      { x0: x0 + 0.08, y0: y0 + h - 2.1, w: w - 0.16, h: 1.7, z: D + depth - 0.85 });
  }
  if (el.kind === 'tpl-balcony-slotted-pier') {
    buildBossGrammar(ctx, { ...el, kind: 'slotted-ladder-pier' },
      { x0: x0 + w - 1.35, y0: railBase, w: 1.25, h: h - 0.9, z: D + depth - 0.85 });
  }
  void leafMatB;
}

function buildRailing(ctx: BuildCtx, el: FacadeElement): void {
  const D = faceZFor(ctx, el);
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const metal = flatMat(ctx, METAL_COLOR, 0.4, 0.7);
  const steel = flatMat(ctx, '#B9C2CC', 0.32, 0.85);
  const glass = railingGlassMat(ctx);
  const k = el.kind;
  const z = D + 0.18;
  const posts = (mat: THREE.Material, step = 3.2, pw = 0.14, name = 'Post') => {
    for (let px = x0; px <= x0 + w + 0.01; px += step) {
      const cx = Math.min(px, x0 + w);
      box(ctx, mat, cx - pw / 2, y0, z - pw / 2, pw, h, pw, { name });
      // Vendor fixing: base plate + 4 anchor bolts + weld collar.
      box(ctx, mat, cx - pw * 1.15, y0, z - pw * 1.15, pw * 2.3, 0.07, pw * 2.3, { cast: false, name: 'PostBasePlate' });
      box(ctx, mat, cx - pw * 0.72, y0 + 0.07, z - pw * 0.72, pw * 1.44, 0.09, pw * 1.44, { cast: false, name: 'WeldCollar' });
      for (const [ox, oz] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]] as const) {
        cylinder(ctx, flatMat(ctx, '#6B7280', 0.35, 0.85), cx + ox * pw, y0 + 0.07, z + oz * pw, 0.035, 0.035, 0.07, 8, { cast: false, name: 'AnchorBolt' });
      }
    }
  };
  const handrail = (mat: THREE.Material, hh = 0.14, dd = 0.2) => {
    box(ctx, mat, x0 - 0.04, y0 + h - hh, z - dd / 2, w + 0.08, hh, dd, {
      name: 'Handrail',
    });
    for (const ex of [x0 - 0.06, x0 + w + 0.02]) {
      box(ctx, mat, ex, y0 + h - hh - 0.02, z - dd / 2 - 0.02, 0.08, hh + 0.04, dd + 0.04, { cast: false, name: 'HandrailEndCap' });
    }
  };
  const bottomRail = (mat: THREE.Material) => {
    box(ctx, mat, x0, y0 + 0.06, z - 0.07, w, 0.13, 0.14, { name: 'BottomRail' });
  };

  if (k === 'frameless-glass-railing') {
    // Frameless: glass panels + silicone joints + U-channel shoe + spigots.
    box(ctx, glass, x0 + 0.06, y0 + 0.22, z - 0.035, w - 0.12, h - 0.3, 0.07, {
      cast: false,
      name: 'GlassPanel',
    });
    box(ctx, steel, x0, y0, z - 0.14, w, 0.24, 0.28, { name: 'BaseShoe' });
    const panelCount = Math.max(2, Math.min(6, Math.round(w / 3.2)));
    for (let pi = 1; pi < panelCount; pi++) {
      const px = x0 + (w * pi) / panelCount;
      box(ctx, flatMat(ctx, '#E8EEF4', 0.6), px - 0.035, y0 + 0.24, z - 0.05, 0.07, h - 0.34, 0.1, {
        cast: false,
        name: 'GlassPanelJoint',
      });
    }
    for (let px = x0 + 0.7; px < x0 + w - 0.3; px += 1.8) {
      box(ctx, steel, px - 0.14, y0 + 0.24, z - 0.16, 0.28, 0.42, 0.32, {
        cast: false,
        name: 'Spigot',
      });
    }
    return;
  }
  if (k === 'glass-handrail-railing' || k === 'glass-posts-railing') {
    box(ctx, glass, x0 + 0.06, y0 + 0.2, z - 0.035, w - 0.12, h - 0.52, 0.07, {
      cast: false,
      name: 'GlassPanel',
    });
    if (k === 'glass-handrail-railing') {
      box(ctx, steel, x0, y0, z - 0.15, w, 0.22, 0.3, { name: 'BaseChannel' });
    }
    const glassPanels = Math.max(2, Math.min(6, Math.round(w / 3.2)));
    for (let pi = 1; pi < glassPanels; pi++) {
      const px = x0 + (w * pi) / glassPanels;
      box(ctx, flatMat(ctx, '#E8EEF4', 0.6), px - 0.035, y0 + 0.22, z - 0.05, 0.07, h - 0.56, 0.1, { cast: false, name: 'GlassPanelJoint' });
    }
    if (k === 'glass-posts-railing') {
      posts(steel, 3.2, 0.15, 'GlassPost');
      for (let px = x0 + 1.6; px < x0 + w - 0.3; px += 3.2) {
        box(ctx, steel, px - 0.16, y0 + h * 0.55, z - 0.13, 0.32, 0.2, 0.26, {
          cast: false,
          name: 'DClamp',
        });
      }
    }
    handrail(steel, 0.15, 0.24);
    return;
  }
  if (k === 'cnc-jaali-rail' || k === 'terracotta-jaali-railing') {
    const railBays = Math.max(2, Math.min(6, Math.round(w / 3.4)));
    for (let b = 0; b < railBays; b++) {
      const bx = x0 + (w * b) / railBays;
      perforatedPanel(ctx, bx + 0.14, y0 + 0.18, z - 0.16, w / railBays - 0.28, h - 0.42, k === 'terracotta-jaali-railing' ? 'sandstone' : 'diamond', k === 'terracotta-jaali-railing' ? '#B55D45' : customColor(el, '#EDEDEA'), k === 'terracotta-jaali-railing' ? '#B55D45' : customColor(el, '#EDEDEA'), 0.22, false);
    }
    handrail(metal);
    bottomRail(metal);
    posts(metal, 3.4, 0.14);
    return;
  }
  if (k === 'perforated-sheet-railing') {
    perforatedPanel(ctx, x0 + 0.08, y0 + 0.16, z - 0.12, w - 0.16, h - 0.4, 'perforated', customColor(el, '#D8DDE3'), customColor(el, '#D8DDE3'), 0.14);
    handrail(metal);
    bottomRail(metal);
    posts(metal, 3.4, 0.14);
    return;
  }
  if (k === 'chain-link-railing') {
    perforatedPanel(ctx, x0 + 0.06, y0 + 0.14, z - 0.08, w - 0.12, h - 0.36, 'mesh', '#C7CED8', '#C7CED8', 0.1);
    handrail(steel, 0.12, 0.16);
    bottomRail(steel);
    posts(steel, 3.4, 0.15);
    return;
  }
  if (k === 'stone-baluster-railing') {
    // Turned stone balusters between piers, moulded coping + plinth curb.
    const stone = texturedMat(ctx, 'stone', customColor(el, '#E4DCCB'), 2, h, 0.85);
    box(ctx, stone, x0 - 0.06, y0 + h - 0.3, z - 0.3, w + 0.12, 0.3, 0.6, {
      name: 'CopingHandrail',
    });
    box(ctx, stone, x0 - 0.04, y0, z - 0.26, w + 0.08, 0.34, 0.52, {
      name: 'PlinthCurb',
    });
    const pierCount = Math.max(2, Math.round(w / 7) + 1);
    const pierXs = Array.from({ length: pierCount }, (_, i) => x0 + 0.3 + ((w - 0.6) * i) / (pierCount - 1));
    for (const px of pierXs) {
      box(ctx, stone, px - 0.3, y0, z - 0.3, 0.6, h - 0.3, 0.6, { name: 'StonePier' });
      box(ctx, stone, px - 0.38, y0 + h - 0.52, z - 0.38, 0.76, 0.24, 0.76, {
        name: 'PierCap',
      });
    }
    for (let bx = x0 + 0.95; bx < x0 + w - 0.7; bx += 0.78) {
      if (pierXs.some((px) => Math.abs(px - bx) < 0.55)) continue;
      // Vase profile: stacked cylinders (foot, belly, neck).
      cylinder(ctx, stone, bx, y0 + 0.34, z, 0.17, 0.2, 0.22, 12, { name: 'BalusterFoot' });
      cylinder(ctx, stone, bx, y0 + 0.56, z, 0.13, 0.24, h - 1.35, 12, { name: 'Baluster' });
      cylinder(ctx, stone, bx, y0 + h - 0.79, z, 0.19, 0.14, 0.24, 12, { name: 'BalusterNeck' });
    }
    return;
  }
  if (k === 'wooden-slat-railing') {
    // Horizontal timber slats with air gaps + solid top cap.
    const wood = texturedMat(ctx, 'wood', customColor(el, WOOD_COLOR), w, 0.4, 0.7);
    handrail(wood, 0.22, 0.3);
    bottomRail(wood);
    posts(flatMat(ctx, shadeHex(WOOD_COLOR, 0.75), 0.7), 3.4, 0.16);
    for (let sy = y0 + 0.42; sy < y0 + h - 0.5; sy += 0.52) {
      box(ctx, wood, x0 + 0.1, sy, z - 0.07, w - 0.2, 0.34, 0.13, {
        cast: false,
        name: 'WoodSlat',
      });
    }
    return;
  }
  if (k === 'bamboo-railing') {
    const bamboo = flatMat(ctx, '#C8A96A', 0.8);
    const node = flatMat(ctx, '#A8894F', 0.8);
    for (let bx = x0 + 0.24; bx < x0 + w - 0.1; bx += 0.44) {
      cylinder(ctx, bamboo, bx, y0, z, 0.1, 0.1, h - 0.16, 10, {
        cast: false,
        name: 'BambooPole',
      });
      for (let ny = y0 + h * 0.3; ny < y0 + h - 0.3; ny += h * 0.3) {
        cylinder(ctx, node, bx, ny, z, 0.12, 0.12, 0.09, 10, {
          cast: false,
          name: 'BambooNode',
        });
      }
    }
    handrail(node, 0.16, 0.26);
    bottomRail(node);
    return;
  }
  if (
    k === 'ms-horizontal-railing' ||
    k === 'ss-pipe-railing' ||
    k === 'wire-rope-railing'
  ) {
    // Horizontal pipes / ropes between stanchion posts (NOT vertical bars).
    const mat2 = k === 'ms-horizontal-railing' ? metal : steel;
    posts(mat2, 3.4, k === 'ss-pipe-railing' ? 0.16 : 0.14, 'Stanchion');
    handrail(mat2, 0.15, 0.2);
    const rows = k === 'wire-rope-railing' ? 5 : k === 'ss-pipe-railing' ? Math.max(3, Math.min(5, Math.round(h / 0.8))) : Math.max(3, Math.min(6, Math.round(h / 0.62)));
    for (let i = 1; i <= rows; i++) {
      const ry = y0 + (h * i) / (rows + 1);
      const pipe = cylinder(
        ctx,
        mat2,
        x0 + w / 2,
        ry - 0.045,
        z,
        k === 'wire-rope-railing' ? 0.035 : 0.055,
        k === 'wire-rope-railing' ? 0.035 : 0.055,
        w - 0.1,
        10,
        { rotZ: Math.PI / 2, cast: false, name: k === 'wire-rope-railing' ? 'WireRope' : 'HorizontalPipe' }
      );
      pipe.rotation.z = Math.PI / 2;
    }
    if (k === 'wire-rope-railing') {
      // Swage turnbuckles at the end posts.
      for (let i = 1; i <= rows; i++) {
        const ry = y0 + (h * i) / (rows + 1);
        for (const tx of [x0 + 0.22, x0 + w - 0.22]) {
          box(ctx, steel, tx - 0.14, ry - 0.06, z - 0.06, 0.28, 0.12, 0.12, {
            cast: false,
            name: 'Turnbuckle',
          });
        }
      }
    }
    return;
  }
  if (k === 'diagonal-cross-railing') {
    posts(metal, 3.4, 0.15, 'Stanchion');
    handrail(metal);
    bottomRail(metal);
    const bays = Math.max(1, Math.round(w / 3.4));
    for (let b = 0; b < bays; b++) {
      const bx0 = x0 + (w * b) / bays + 0.12;
      const bx1 = x0 + (w * (b + 1)) / bays - 0.12;
      barBetween(ctx, metal, bx0, y0 + 0.24, bx1, y0 + h - 0.3, z - 0.05, 0.11, 0.09, 'DiagonalBrace');
      barBetween(ctx, metal, bx0, y0 + h - 0.3, bx1, y0 + 0.24, z - 0.05, 0.11, 0.09, 'DiagonalBrace');
    }
    return;
  }
  if (k === 'cast-iron-ornate-railing') {
    // Newel posts with ball finials, spear pickets, C-scroll volutes.
    handrail(metal, 0.16, 0.22);
    box(ctx, metal, x0, y0 + h * 0.72, z - 0.06, w, 0.11, 0.12, { cast: false, name: 'FriezeRail' });
    box(ctx, metal, x0, y0 + h * 0.24, z - 0.06, w, 0.11, 0.12, { cast: false, name: 'FriezeRailLower' });
    bottomRail(metal);
    for (const px of [x0 + 0.14, x0 + w - 0.14]) {
      box(ctx, metal, px - 0.14, y0, z - 0.14, 0.28, h, 0.28, { name: 'NewelPost' });
      sphere(ctx, metal, px, y0 + h + 0.16, z, 0.21, 'BallFinial');
    }
    for (let bx = x0 + 0.55; bx < x0 + w - 0.35; bx += 0.52) {
      box(ctx, metal, bx, y0 + 0.16, z - 0.045, 0.09, h - 0.42, 0.09, {
        cast: false,
        name: 'Picket',
      });
      const spear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 4), metal);
      spear.position.set(bx + 0.045, y0 + h - 0.12, z);
      spear.rotation.y = Math.PI / 4;
      spear.name = 'SpearFinial';
      addObj(ctx, spear);
    }
    for (let cx = x0 + 1.1; cx < x0 + w - 0.7; cx += 2.1) {
      for (const dir of [-1, 1]) {
        const scroll = new THREE.Mesh(
          new THREE.TorusGeometry(0.34, 0.055, 8, 20, Math.PI * 1.45),
          metal
        );
        scroll.position.set(cx + dir * 0.36, y0 + h * 0.42, z);
        scroll.rotation.z = dir > 0 ? 0.4 : Math.PI - 0.4;
        scroll.name = 'ScrollVolute';
        addObj(ctx, scroll);
      }
    }
    return;
  }
  if (k === 'wood-ms-hybrid-railing') {
    // Timber handrail on MS saddle brackets over charcoal MS bar frame.
    const wood = texturedMat(ctx, 'wood', customColor(el, WOOD_COLOR), w, 0.4, 0.65);
    handrail(wood, 0.24, 0.34);
    posts(metal, 3.4, 0.14);
    bottomRail(metal);
    for (let bx = x0 + 0.4; bx < x0 + w - 0.2; bx += 0.52) {
      box(ctx, metal, bx, y0 + 0.16, z - 0.045, 0.09, h - 0.55, 0.09, {
        cast: false,
        name: 'Bar',
      });
    }
    for (let px = x0 + 0.4; px < x0 + w; px += 3.4) {
      box(ctx, metal, px - 0.09, y0 + h - 0.42, z - 0.09, 0.18, 0.2, 0.18, {
        cast: false,
        name: 'SaddleBracket',
      });
    }
    return;
  }
  // MS vertical / square-tube / flat-bar: profile-correct verticals + rails.
  const profile =
    k === 'ms-square-tube-railing'
      ? { bw: 0.17, bd: 0.17, step: 0.62 }
      : k === 'ms-flat-bar-railing'
        ? { bw: 0.2, bd: 0.055, step: 0.55 }
        : { bw: 0.09, bd: 0.09, step: 0.5 };
  posts(metal, 3.4, k === 'ms-square-tube-railing' ? 0.2 : 0.15, 'Post');
  handrail(metal, k === 'ms-flat-bar-railing' ? 0.11 : 0.15, k === 'ms-flat-bar-railing' ? 0.3 : 0.2);
  bottomRail(metal);
  if (k === 'ms-flat-bar-railing') {
    box(ctx, metal, x0, y0 + h * 0.52, z - 0.1, w, 0.1, 0.2, {
      cast: false,
      name: 'MidStrap',
    });
  }
  for (let bx = x0 + 0.35; bx < x0 + w - 0.2; bx += profile.step) {
    box(ctx, metal, bx, y0 + 0.16, z - profile.bd / 2, profile.bw, h - 0.36, profile.bd, {
      cast: false,
      name: 'Bar',
    });
  }
}

function buildRoofElement(ctx: BuildCtx, el: FacadeElement): void {
  const D = ctx.depth;
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const k = el.kind;
  const color = customColor(el, DEFAULT_WALL_COLOR);
  const wall = wallMat(ctx, color, undefined, w, h);
  const trim = flatMat(ctx, SLAB_COLOR, 0.6);
  const metal = flatMat(ctx, METAL_COLOR, 0.4, 0.7);
  const z0 = D + 0.03;

  if (k === 'sloped-tile-roof') {
    // Sloped tiled canopy: pitched slab, tile courses, ridge + eaves fascia,
    // diagonal support brackets.
    const tile = texturedMat(ctx, 'tile', customColor(el, '#A8552F'), w, 3.4, 0.85);
    const slab = box(ctx, tile, x0, y0 + h - 1.15, D - 0.3, w, 0.26, 3.4, {
      name: 'SlopedRoof',
    });
    slab.rotation.x = 0.42;
    slab.position.set(x0 + w / 2, y0 + h - 0.62, D + 1.25);
    box(ctx, trim, x0, y0 + h - 0.28, D - 0.42, w, 0.34, 0.4, { name: 'RidgeCap' });
    box(ctx, trim, x0, y0 + h - 1.62, D + 2.62, w, 0.4, 0.24, { name: 'EavesFascia' });
    for (const cx of [x0 + w * 0.1, x0 + w * 0.9]) {
      barBetween3D(ctx, trim, cx, y0, D + 0.1, cx, y0 + h - 1.5, D + 2.45, 0.28, 'RoofBracket');
    }
    return;
  }
  if (k === 'gable-roof-section') {
    // Twin sloped planes meeting at a ridge + barge trims + ridge cap.
    const tile = texturedMat(ctx, 'tile', customColor(el, '#A8552F'), w, 3, 0.85);
    const ridgeY = y0 + h;
    const eaveY = y0 + h * 0.18;
    const half = w / 2;
    for (const sideSign of [-1, 1]) {
      const plane = box(ctx, tile, 0, 0, 0, Math.hypot(half, ridgeY - eaveY) + 0.4, 0.24, 3.2, {
        name: 'GablePlane',
      });
      plane.position.set(x0 + w / 2 + sideSign * half * 0.5, (ridgeY + eaveY) / 2, D + 1.1);
      plane.rotation.z = sideSign * Math.atan2(ridgeY - eaveY, half);
    }
    box(ctx, trim, x0 + w / 2 - 0.24, ridgeY - 0.1, D - 0.45, 0.48, 0.34, 3.3, {
      name: 'RidgeCap',
    });
    // Triangular gable infill at the front.
    const tri = new THREE.Shape();
    tri.moveTo(0, 0);
    tri.lineTo(w, 0);
    tri.lineTo(w / 2, ridgeY - eaveY);
    tri.closePath();
    extrudeShape(ctx, wall, tri, x0, eaveY, D + 2.55, 0.22, 'GableInfill');
    const vent = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.34, 0.1, 18),
      flatMat(ctx, '#3A3F47', 0.8)
    );
    vent.rotation.x = Math.PI / 2;
    vent.position.set(x0 + w / 2, eaveY + (ridgeY - eaveY) * 0.42, D + 2.82);
    vent.name = 'GableVent';
    addObj(ctx, vent);
    return;
  }
  if (k === 'hip-roof-section') {
    // Four sloped planes to a short ridge: front/back trapezoids + hip sides.
    const tile = texturedMat(ctx, 'tile', customColor(el, '#A8552F'), w, 3, 0.85);
    const depthR = 4.6;
    const ridgeLen = w * 0.42;
    const front = box(ctx, tile, 0, 0, 0, w + 0.5, 0.24, Math.hypot(h, depthR / 2) + 0.3, {
      name: 'HipFrontPlane',
    });
    front.position.set(x0 + w / 2, y0 + h / 2, D + depthR * 0.72);
    front.rotation.x = Math.atan2(h, depthR / 2);
    const back = box(ctx, tile, 0, 0, 0, w + 0.5, 0.24, Math.hypot(h, depthR / 2) + 0.3, {
      name: 'HipBackPlane',
    });
    back.position.set(x0 + w / 2, y0 + h / 2, D + depthR * 0.28);
    back.rotation.x = -Math.atan2(h, depthR / 2);
    for (const sideSign of [-1, 1]) {
      const hip = box(ctx, tile, 0, 0, 0, Math.hypot(h, (w - ridgeLen) / 2) + 0.3, 0.24, depthR, {
        name: 'HipSidePlane',
      });
      hip.position.set(
        x0 + w / 2 + sideSign * (ridgeLen / 2 + (w - ridgeLen) / 4),
        y0 + h / 2,
        D + depthR / 2
      );
      hip.rotation.z = -sideSign * Math.atan2(h, (w - ridgeLen) / 2);
    }
    box(ctx, trim, x0 + (w - ridgeLen) / 2 - 0.15, y0 + h - 0.08, D + depthR / 2 - 0.26, ridgeLen + 0.3, 0.32, 0.52, {
      name: 'RidgeCap',
    });
    box(ctx, trim, x0 - 0.25, y0 - 0.14, D + depthR - 0.3, w + 0.5, 0.3, 0.34, {
      name: 'EavesFascia',
    });
    return;
  }
  if (k === 'terrace-pergola-roof' || k === 'roof-pergola-canopy') {
    const wood = texturedMat(ctx, 'wood', customColor(el, '#9C6639'), w, 0.5, 0.7);
    const postTop = y0 + h;
    {
      const postXs = w > 9 ? [x0 + 0.25, x0 + w / 2, x0 + w - 0.25] : [x0 + 0.25, x0 + w - 0.25];
      for (const px of postXs) {
        box(ctx, wood, px - 0.17, y0, D + 2.4, 0.34, h - 0.6, 0.34, { name: 'PergolaPost' });
      }
    }
    box(ctx, wood, x0, postTop - 0.62, D + 2.2, w, 0.36, 0.42, { name: 'PergolaBeam' });
    box(ctx, wood, x0, postTop - 0.62, D - 0.1, w, 0.36, 0.42, { name: 'WallBeam' });
    for (let sx = x0 + 0.1; sx < x0 + w - 0.5; sx += 1.15) {
      box(ctx, wood, sx, postTop - 0.28, D - 0.25, 0.55, 0.28, 3.1, { name: 'PergolaRafter' });
    }
    // 2D canopy is open rafters only — no invented louver blades.
    return;
  }
  if (k === 'terrace-shade-sail') {
    // Tensioned triangular sail membrane on three masts with cables.
    const mastMat = flatMat(ctx, '#8A94A3', 0.35, 0.8);
    const apex = { x: x0 + w / 2, y: y0 + h, z: D + 0.4 };
    const left = { x: x0 + 0.3, y: y0 + h * 0.62, z: D + 3.1 };
    const right = { x: x0 + w - 0.3, y: y0 + h * 0.62, z: D + 3.1 };
    for (const p of [apex, left, right]) {
      cylinder(ctx, mastMat, p.x, y0, p.z, 0.11, 0.13, p.y - y0, 12, { name: 'SailMast' });
    }
    const sailShape = new THREE.Shape();
    sailShape.moveTo(apex.x, apex.y);
    sailShape.quadraticCurveTo(x0 + w * 0.18, y0 + h * 0.78, left.x, left.y);
    sailShape.quadraticCurveTo(x0 + w / 2, y0 + h * 0.5, right.x, right.y);
    sailShape.quadraticCurveTo(x0 + w * 0.82, y0 + h * 0.78, apex.x, apex.y);
    const sailGeo = new THREE.ShapeGeometry(sailShape, 16);
    const sail = new THREE.Mesh(
      sailGeo,
      new THREE.MeshStandardMaterial({
        color: customColor(el, '#F2E8D5'),
        roughness: 0.9,
        side: THREE.DoubleSide,
      })
    );
    sail.position.z = D + 1.7;
    sail.rotation.x = -0.32;
    sail.castShadow = true;
    sail.name = 'ShadeSail';
    addObj(ctx, sail);
    barBetween(ctx, mastMat, apex.x, apex.y, left.x, left.y, D + 1.7, 0.045, 0.045, 'SailCable');
    barBetween(ctx, mastMat, apex.x, apex.y, right.x, right.y, D + 1.7, 0.045, 0.045, 'SailCable');
    return;
  }
  if (k === 'solar-panel') {
    const panelMat = texturedMat(ctx, 'solar', '#1E3A5F', 3.4, 2.2, 0.35);
    const cols = Math.max(1, Math.floor(w / 3.6));
    const pw = (w - 0.6) / cols;
    for (let i = 0; i < cols; i++) {
      const px = x0 + 0.3 + i * pw;
      const panel = box(ctx, panelMat, 0, 0, 0, pw - 0.24, 0.14, 2.7, { name: 'SolarPanel' });
      panel.position.set(px + pw / 2, y0 + h * 0.58, D + 1.5);
      panel.rotation.x = 0.5;
      box(ctx, flatMat(ctx, '#C7CED8', 0.4, 0.7), px + pw / 2 - 0.07, y0, D + 2.45, 0.14, h * 0.72, 0.14, {
        name: 'PanelLeg',
      });
      box(ctx, flatMat(ctx, '#C7CED8', 0.4, 0.7), px + pw / 2 - 0.07, y0, D + 0.55, 0.14, h * 0.3, 0.14, {
        name: 'PanelLeg',
      });
    }
    return;
  }
  if (k === 'solar-water-heater') {
    // Horizontal storage tank on a frame + evacuated tube collector.
    const tankY = y0 + h - 1.05;
    const tank = cylinder(ctx, flatMat(ctx, '#E8EDF3', 0.4, 0.3), x0 + w / 2, tankY, D + 0.85, 0.85, 0.85, w * 0.72, 20, {
      rotZ: Math.PI / 2,
      name: 'StorageTank',
    });
    tank.rotation.z = Math.PI / 2; tank.position.y = tankY + 0.85;
    for (const fx of [0.28, 0.72]) {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.87, 0.045, 8, 24),
        flatMat(ctx, '#8A94A3', 0.4, 0.7)
      );
      band.position.set(x0 + w * fx, tankY + 0.85, D + 0.85);
      band.rotation.y = Math.PI / 2;
      band.name = 'TankBand';
      addObj(ctx, band);
    }
    for (let tx = x0 + w * 0.18; tx < x0 + w * 0.84; tx += 0.42) {
      const tube = cylinder(ctx, flatMat(ctx, '#2E5E8C', 0.3, 0.4), tx, y0 + 0.25, D + 1.75, 0.11, 0.11, h - 1.9, 10, {
        cast: false,
        name: 'EvacuatedTube',
      });
      tube.rotation.x = 0.55;
      tube.position.y = y0 + (h - 1.9) / 2 + 0.35;
      tube.position.z = D + 1.55;
    }
    box(ctx, metal, x0 + w * 0.12, y0, D + 2.35, 0.16, h * 0.3, 0.16, { name: 'HeaterLeg' });
    box(ctx, metal, x0 + w * 0.88, y0, D + 2.35, 0.16, h * 0.3, 0.16, { name: 'HeaterLeg' });
    return;
  }
  if (k === 'overhead-water-tank' || k === 'overhead-water-tank-stand') {
    const tankMat = flatMat(ctx, customColor(el, '#E8E4DA'), 0.7);
    const r = Math.min(w, 3.4) / 2;
    const cx = x0 + w / 2;
    const cz = D + 1.1;
    const standH = k === 'overhead-water-tank-stand' ? h * 0.32 : 0.45;
    if (k === 'overhead-water-tank-stand') {
      // X-braced MS stand + platform (2D), tank sits on top.
      const legXs = [cx - r + 0.2, cx + r - 0.2];
      const legZs = [cz - r + 0.2, cz + r - 0.2];
      for (const lx of legXs) for (const lz of legZs) {
        box(ctx, metal, lx - 0.09, y0, lz - 0.09, 0.18, standH, 0.18, { name: 'StandLeg' });
      }
      barBetween(ctx, metal, legXs[0], y0 + 0.15, legXs[1], y0 + standH - 0.15, legZs[1], 0.09, 0.09, 'StandXBrace');
      barBetween(ctx, metal, legXs[0], y0 + standH - 0.15, legXs[1], y0 + 0.15, legZs[1], 0.09, 0.09, 'StandXBrace');
      box(ctx, trim, cx - r - 0.25, y0 + standH - 0.12, cz - r - 0.25, (r + 0.25) * 2, 0.24, (r + 0.25) * 2, { name: 'StandPlatform' });
    }
    cylinder(ctx, tankMat, cx, y0 + standH, cz, r, r, h - standH - 0.6, 24, { name: 'WaterTank' });
    cylinder(ctx, tankMat, cx, y0 + h - 0.6, cz, r * 0.55, r, 0.45, 24, { name: 'TankLid' });
    cylinder(ctx, flatMat(ctx, shadeHex(customColor(el, '#E8E4DA'), 0.8), 0.7), cx, y0 + h - 0.15, cz, r * 0.34, r * 0.34, 0.16, 18, {
      name: 'TankCap',
    });
    for (let ry = y0 + standH + 0.9; ry < y0 + h - 1.1; ry += 1.15) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(r + 0.015, 0.05, 8, 28), tankMat);
      rib.position.set(cx, ry, cz);
      rib.rotation.x = Math.PI / 2;
      rib.name = 'TankRib';
      addObj(ctx, rib);
    }
    box(ctx, trim, cx - r - 0.25, y0 + 0.22, cz - r - 0.25, (r + 0.25) * 2, 0.26, (r + 0.25) * 2, {
      name: 'TankPlinth',
    });
    for (const [lx, lz] of [
      [cx - r + 0.25, cz - r + 0.25],
      [cx + r - 0.25, cz - r + 0.25],
      [cx - r + 0.25, cz + r - 0.25],
      [cx + r - 0.25, cz + r - 0.25],
    ]) {
      box(ctx, trim, lx - 0.14, y0, lz - 0.14, 0.28, 0.45, 0.28, { name: 'TankLeg' });
    }
    // Outlet pipe down the front.
    cylinder(ctx, flatMat(ctx, '#E8EDF3', 0.6), cx + r * 0.72, y0, cz + r * 0.72, 0.09, 0.09, h * 0.55, 10, {
      cast: false,
      name: 'OutletPipe',
    });
    return;
  }
  if (k === 'skylight') {
    // Raised curb + pyramid glass cap + ridge finial.
    box(ctx, trim, x0 - 0.12, y0, D + 0.3, w + 0.24, 0.85, 2.5, { name: 'SkylightCurb' });
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(Math.min(w, 3.2) * 0.72, Math.max(0.9, h - 1.1), 4),
      glassMat(ctx)
    );
    cap.position.set(x0 + w / 2, y0 + 0.85 + Math.max(0.9, h - 1.1) / 2, D + 1.55);
    cap.rotation.y = Math.PI / 4;
    cap.scale.z = 1.45;
    cap.name = 'SkylightPyramid';
    addObj(ctx, cap);
    box(ctx, metal, x0 - 0.16, y0 + 0.82, D + 0.24, w + 0.32, 0.16, 2.62, { name: 'SkylightFrame' });
    sphere(ctx, metal, x0 + w / 2, y0 + h + 0.05, D + 1.55, 0.17, 'SkylightFinial');
    return;
  }
  if (k === 'chimney') {
    const brick = texturedMat(ctx, 'brick', customColor(el, '#A8502F'), w, h, 0.9);
    box(ctx, brick, x0, y0, D + 0.45, w, h - 0.55, 1.7, { name: 'ChimneyStack' });
    box(ctx, trim, x0 - 0.18, y0 + h - 0.55, D + 0.3, w + 0.36, 0.3, 2.0, { name: 'ChimneyCap' });
    box(ctx, flatMat(ctx, '#3A3F47', 0.9), x0 + w * 0.22, y0 + h - 0.25, D + 0.72, w * 0.56, 0.26, 1.16, {
      cast: false,
      name: 'FlueOpening',
    });
    cylinder(ctx, flatMat(ctx, '#8A94A3', 0.4, 0.7), x0 + w / 2, y0 + h - 0.55, D + 1.3, 0.34, 0.42, 0.5, 16, {
      name: 'FluePot',
    });
    return;
  }
  if (k === 'roof-vent') {
    // Spinning turbine vent: duct + ribbed spherical cowl.
    cylinder(ctx, flatMat(ctx, '#B9C2CC', 0.4, 0.7), x0 + w / 2, y0, D + 1.0, w * 0.26, w * 0.3, h * 0.42, 18, {
      name: 'VentDuct',
    });
    const cowlY = y0 + h * 0.68;
    sphere(ctx, flatMat(ctx, '#C7CED8', 0.38, 0.75), x0 + w / 2, cowlY, D + 1.0, Math.min(w * 0.42, 1.15), 'TurbineCowl');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rib = box(ctx, flatMat(ctx, '#9AA3AD', 0.45, 0.7), 0, 0, 0, 0.07, Math.min(w * 0.72, 1.9), 0.3, {
        cast: false,
        name: 'TurbineVane',
      });
      rib.position.set(
        x0 + w / 2 + Math.cos(a) * Math.min(w * 0.4, 1.05),
        cowlY,
        D + 1.0 + Math.sin(a) * Math.min(w * 0.4, 1.05)
      );
      rib.rotation.y = -a + 0.5;
    }
    cylinder(ctx, flatMat(ctx, '#8A94A3', 0.4, 0.7), x0 + w / 2, y0 + h - 0.22, D + 1.0, 0.3, 0.42, 0.24, 14, {
      name: 'VentCap',
    });
    return;
  }
  if (k === 'roof-access-hatch') {
    // Closed flat lid on full-height curb + front handle (2D).
    box(ctx, trim, x0 - 0.14, y0, D + 0.35, w + 0.28, Math.max(0.8, h - 0.35), 2.6, { name: 'HatchKerb' });
    box(ctx, flatMat(ctx, customColor(el, '#9AA3AD'), 0.45, 0.6), x0 - 0.06, y0 + h - 0.35, D + 0.28, w + 0.12, 0.22, 2.74, {
      name: 'HatchLid',
    });
    box(ctx, metal, x0 + w / 2 - 0.45, y0 + h - 0.72, D + 2.92, 0.9, 0.1, 0.12, {
      cast: false,
      name: 'GrabHandle',
    });
    return;
  }
  if (k === 'staircase-mumty-room' || k === 'lift-headroom' || k === 'staircase-mumty') {
    // Stair/lift room mass: walls, overhanging slab roof, door (mumty) or
    // louver vent (lift), parapet band.
    const roomD = 4.4;
    box(ctx, wall, x0, y0, D - 1.2, w, h - 0.65, roomD, { name: 'RoomMass' });
    box(ctx, trim, x0 - 0.35, y0 + h - 0.65, D - 1.55, w + 0.7, 0.42, roomD + 0.7, {
      name: 'RoofSlab',
    });
    box(ctx, flatMat(ctx, SLAB_COLOR, 0.65), x0 - 0.35, y0 + h - 0.23, D - 1.55, w + 0.7, 0.24, roomD + 0.7, {
      name: 'ParapetBand',
    });
    const frontZ = D - 1.2 + roomD;
    if (k === 'lift-headroom') {
      // Upper louver + lower service door (2D), no slit window.
      louverPanel(ctx, x0 + w * 0.15, y0 + h - 2.6, frontZ + 0.03, w * 0.7, 1.6, '#5B6572', 0.18);
      const sdW = Math.min(3, w * 0.4);
      box(ctx, flatMat(ctx, '#E8EDF3', 0.65), x0 + (w - sdW) / 2, y0, frontZ + 0.04, sdW, Math.max(3, h - 3.4), 0.16, {
        name: 'LiftServiceDoor',
      });
      box(ctx, metal, x0 + (w + sdW) / 2 - 0.5, y0 + 2.6, frontZ + 0.22, 0.34, 0.09, 0.09, {
        cast: false, name: 'Handle',
      });
    } else {
      const doorW = Math.min(3.2, w * 0.42);
      const dx = k === 'staircase-mumty-room' ? x0 + w * 0.12 : x0 + (w - doorW) / 2;
      // White panelled door (2D), not wood.
      box(ctx, flatMat(ctx, '#FAFBFD', 0.65), dx, y0, frontZ + 0.04, doorW, Math.max(4, h - 2.1), 0.16, {
        name: 'MumtyDoor',
      });
      box(ctx, flatMat(ctx, '#E2E8F0', 0.65), dx + 0.3, y0 + h * 0.42, frontZ + 0.2, doorW - 0.6, h * 0.3, 0.06, {
        cast: false,
        name: 'DoorPanel',
      });
      const knob = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 12, 10),
        flatMat(ctx, BRASS_COLOR, 0.35, 0.85)
      );
      knob.position.set(dx + doorW - 0.42, y0 + 3, frontZ + 0.3);
      knob.name = 'Handle';
      addObj(ctx, knob);
      if (k === 'staircase-mumty-room') {
        // Tall slit window right of the door (2D).
        box(ctx, glassMat(ctx), x0 + w * 0.76, y0 + h * 0.3, frontZ + 0.04, Math.min(1.4, w * 0.16), h * 0.5, 0.1, {
          cast: false,
          name: 'MumtyWindow',
        });
      }
      // staircase-mumty 2D has door only — no invented window strip.
    }
    return;
  }
  if (k === 'planter-box' || k === 'roof-garden-bed' || k === 'roof-terrace-planter') {
    // Raised bed walls + soil + shrub row.
    const bedMat = texturedMat(ctx, 'terracotta', '#A8552F', w, h, 0.9);
    box(ctx, bedMat, x0, y0, z0 + 0.4, w, h * 0.72, 1.9, { name: 'GardenBed' });
    box(ctx, flatMat(ctx, '#4A3826', 1), x0 + 0.16, y0 + h * 0.72, z0 + 0.56, w - 0.32, 0.16, 1.58, {
      cast: false,
      name: 'Soil',
    });
    box(ctx, trim, x0 - 0.08, y0 + h * 0.72 - 0.04, z0 + 0.32, w + 0.16, 0.18, 2.06, {
      name: 'BedCoping',
    });
    for (let px = x0 + 0.9; px < x0 + w - 0.5; px += 1.6) {
      shrub(ctx, px, y0 + h * 0.72 + 0.62, z0 + 1.35, 0.72);
    }
    return;
  }
  // Fallback (registry guard warns if a future kind lands here).
  box(ctx, wall, x0, y0, z0, w, h, 3.2, { name: 'RoofRoom' });
  box(ctx, trim, x0 - 0.3, y0 + h, z0 - 0.3, w + 0.6, 0.4, 3.8, { name: 'RoofSlab' });
}

function buildGateCompound(ctx: BuildCtx, el: FacadeElement): void {
  const D = ctx.depth;
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const k = el.kind;
  const z = D + 2.1;

  if (k === 'gate-transom-grille') {
    // Framed grille panel above the gate: slim vertical bars in a frame.
    const metal = flatMat(ctx, METAL_COLOR, 0.45, 0.7);
    box(ctx, metal, x0, y0 + h - 0.22, z, w, 0.22, 0.18, { name: 'TransomFrame' });
    box(ctx, metal, x0, y0, z, w, 0.22, 0.18, { name: 'TransomFrame' });
    box(ctx, metal, x0, y0, z, 0.22, h, 0.18, { name: 'TransomFrame' });
    box(ctx, metal, x0 + w - 0.22, y0, z, 0.22, h, 0.18, { name: 'TransomFrame' });
    for (let px = x0 + 0.55; px < x0 + w - 0.3; px += 0.55) {
      box(ctx, metal, px, y0 + 0.15, z + 0.02, 0.08, h - 0.3, 0.08, { cast: false, name: 'TransomBar' });
    }
    return;
  }
  if (k === 'gate-pillar' || k === 'gate-pillar-led-lamp') {
    const pillarCol = el.color && el.color !== '#FFFFFF' ? el.color : '#EDE9DF';
    box(ctx, texturedMat(ctx, 'plaster', pillarCol, w, h, 0.9), x0, y0, z - 0.3, w, h, 1.1, { name: 'Pillar' });
    // Recessed panel moulding on the pillar face (2D panel lines).
    const mould = flatMat(ctx, shadeHex(pillarCol, 0.82), 0.85);
    const mx = x0 + w * 0.18;
    const mw = w * 0.64;
    box(ctx, mould, mx, y0 + h * 0.78, z + 0.84, mw, 0.09, 0.07, { cast: false });
    box(ctx, mould, mx, y0 + h * 0.18, z + 0.84, mw, 0.09, 0.07, { cast: false });
    box(ctx, mould, mx, y0 + h * 0.18, z + 0.84, 0.09, h * 0.6, 0.07, { cast: false });
    box(ctx, mould, mx + mw - 0.09, y0 + h * 0.18, z + 0.84, 0.09, h * 0.6, 0.07, { cast: false });
    // Stepped cap.
    box(ctx, flatMat(ctx, SLAB_COLOR, 0.6), x0 - 0.15, y0 + h, z - 0.45, w + 0.3, 0.28, 1.4, { name: 'PillarCap' });
    box(ctx, flatMat(ctx, '#E2E8F0', 0.6), x0 - 0.05, y0 + h + 0.28, z - 0.35, w + 0.1, 0.16, 1.2, { name: 'PillarCapStep' });
    box(ctx, flatMat(ctx, '#94A3B8', 0.85), x0 - 0.08, y0 + h - 0.1, z + 0.92, w + 0.16, 0.06, 0.05, { cast: false, name: 'PillarCapDrip' });
    box(ctx, flatMat(ctx, shadeHex(pillarCol, 0.78), 0.9), x0 - 0.08, y0, z - 0.38, w + 0.16, 0.42, 1.26, { name: 'PillarBaseSkirting' });
    if (k === 'gate-pillar-led-lamp') {
      // Lantern fixture: dark housing + amber glowing core + cap (2D lamp).
      const housing = flatMat(ctx, '#2B2F36', 0.5, 0.5);
      const glow = mat(ctx, 'lamp-glow', () => new THREE.MeshStandardMaterial({
        color: '#FFC766', emissive: '#FFB347', emissiveIntensity: 1.6, roughness: 0.4,
      }));
      const lx = x0 + w / 2;
      const lz = z + 0.25;
      box(ctx, housing, lx - 0.34, y0 + h + 0.44, lz - 0.34, 0.68, 0.12, 0.68, { name: 'LampBase' });
      box(ctx, glow, lx - 0.26, y0 + h + 0.56, lz - 0.26, 0.52, 0.62, 0.52, { cast: false, name: 'LampGlow' });
      for (const [ox, oz] of [[-0.32, -0.32], [0.24, -0.32], [-0.32, 0.24], [0.24, 0.24]] as const) {
        box(ctx, housing, lx + ox, y0 + h + 0.56, lz + oz, 0.08, 0.62, 0.08, { cast: false });
      }
      box(ctx, housing, lx - 0.42, y0 + h + 1.18, lz - 0.42, 0.84, 0.14, 0.84, { name: 'LampCap' });
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), housing);
      finial.position.set(lx, y0 + h + 1.42, lz);
      finial.name = 'LampFinial';
      addObj(ctx, finial);
    }
    return;
  }
  if (k === 'compound-wall' || k === 'compound-wall-panel') {
    const wallCol = customColor(el, '#E8E4DA');
    box(ctx, texturedMat(ctx, 'plaster', wallCol, w, h, 0.95), x0, y0 + 0.34, z - 0.3, w, h - 0.34, 0.75, {
      name: 'CompoundWall',
    });
    box(ctx, flatMat(ctx, shadeHex(wallCol, 0.78), 0.9), x0 - 0.06, y0, z - 0.36, w + 0.12, 0.34, 0.87, {
      name: 'WallPlinth',
    });
    box(ctx, flatMat(ctx, SLAB_COLOR, 0.6), x0 - 0.12, y0 + h, z - 0.42, w + 0.24, 0.3, 0.99, {
      name: 'WallCoping',
    });
    box(ctx, flatMat(ctx, '#94A3B8', 0.85), x0 + 0.08, y0 + h - 0.1, z + 0.55, w - 0.16, 0.06, 0.05, { cast: false, name: 'CopingDripGroove' });
    for (let jx = x0 + 8; jx < x0 + w - 0.5; jx += 8) {
      box(ctx, flatMat(ctx, '#94A3B8', 0.85), jx - 0.03, y0 + h + 0.02, z + 0.55, 0.06, 0.26, 0.05, { cast: false, name: 'CopingJoint' });
      box(ctx, flatMat(ctx, shadeHex(wallCol, 0.72), 0.9), jx - 0.035, y0 + 0.4, z + 0.45, 0.07, h - 0.5, 0.04, { cast: false, name: 'WallPanelJoint' });
    }
    if (k === 'compound-wall-panel') {
      // Recessed panel moulding frame(s) on the wall face.
      const mould = flatMat(ctx, shadeHex(wallCol, 0.8), 0.85);
      const bays = Math.max(1, Math.round(w / 6));
      for (let i = 0; i < bays; i++) {
        const bx = x0 + (w * i) / bays + 0.55;
        const bw = w / bays - 1.1;
        const by = y0 + h * 0.24;
        const bh = h * 0.52;
        box(ctx, mould, bx, by + bh, z + 0.47, bw, 0.09, 0.05, { cast: false, name: 'WallPanelMoulding' });
        box(ctx, mould, bx, by, z + 0.47, bw, 0.09, 0.05, { cast: false, name: 'WallPanelMoulding' });
        box(ctx, mould, bx, by, z + 0.47, 0.09, bh, 0.05, { cast: false, name: 'WallPanelMoulding' });
        box(ctx, mould, bx + bw - 0.09, by, z + 0.47, 0.09, bh, 0.05, { cast: false, name: 'WallPanelMoulding' });
      }
    }
    return;
  }
  // Gates: kind-faithful infill, tracks, braces and ornament (2D look).
  const metal = flatMat(ctx, METAL_COLOR, 0.45, 0.75);
  const darkMetal = flatMat(ctx, '#2F3644', 0.45, 0.7);
  const wood = texturedMat(ctx, 'wood', el.color && el.color !== '#FFFFFF' ? el.color : WOOD_COLOR, w, h, 0.7);
  const vwood = texturedMat(ctx, 'vwood', el.color && el.color !== '#FFFFFF' ? el.color : WOOD_COLOR, w, h, 0.7);
  const brass = flatMat(ctx, BRASS_COLOR, 0.35, 0.85);
  const SWING_GATES = new Set(['main-gate','double-swing-gate','wicket-gate','pedestrian-wicket-gate','garden-gate','picket-gate','wooden-plank-gate','ms-designer-gate','wood-steel-combo-gate','arched-top-gate','royal-double-swing-gate']);
  const frameGate = (gx: number, gw: number, gz: number, mat2: THREE.Material = metal) => {
    box(ctx, mat2, gx, y0, gz, 0.32, h, 0.24, { name: 'GatePost' });
    box(ctx, mat2, gx + gw - 0.32, y0, gz, 0.32, h, 0.24, { name: 'GatePost' });
    box(ctx, mat2, gx, y0 + h - 0.3, gz, gw, 0.3, 0.2, { name: 'GateTopRail' });
    box(ctx, mat2, gx, y0 + 0.08, gz, gw, 0.3, 0.2, { name: 'GateBottomRail' });
    // Vendor hardware on every framed leaf: post caps, three barrel
    // hinges with leaf plates on both stiles, weld collars at rails.
    for (const px of [gx + 0.16, gx + gw - 0.16]) {
      box(ctx, mat2, px - 0.2, y0 + h, gz - 0.02, 0.4, 0.1, 0.28, { cast: false, name: 'GatePostCap' });
      for (const fy of SWING_GATES.has(k) ? [0.16, 0.5, 0.84] : []) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.52, 14), mat2);
        barrel.position.set(px, y0 + h * fy, gz + 0.3);
        barrel.name = 'GateHinge';
        addObj(ctx, barrel);
        box(ctx, mat2, px - 0.16, y0 + h * fy - 0.22, gz + 0.24, 0.32, 0.44, 0.05, { cast: false, name: 'GateHingeLeaf' });
      }
    }
    for (const wy of [y0 + 0.38, y0 + h - 0.34]) {
      box(ctx, mat2, gx + 0.3, wy, gz + 0.2, 0.12, 0.12, 0.06, { cast: false, name: 'WeldCollar' });
      box(ctx, mat2, gx + gw - 0.42, wy, gz + 0.2, 0.12, 0.12, 0.06, { cast: false, name: 'WeldCollar' });
    }
  };
  const gateLock = (lx: number, gz: number) => {
    // Lock box + lever + key cylinder + drop bolt to ground socket.
    box(ctx, darkMetal, lx - 0.22, y0 + h * 0.42, gz + 0.24, 0.44, 0.95, 0.16, { cast: false, name: 'GateLockBox' });
    box(ctx, brass, lx - 0.5, y0 + h * 0.42 + 0.62, gz + 0.44, 0.55, 0.09, 0.09, { cast: false, name: 'GateLever' });
    const key = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.07, 14), brass);
    key.rotation.x = Math.PI / 2;
    key.position.set(lx, y0 + h * 0.42 + 0.3, gz + 0.42);
    key.name = 'GateKeyCylinder';
    addObj(ctx, key);
    cylinder(ctx, darkMetal, lx, y0 + 0.02, gz + 0.32, 0.055, 0.055, h * 0.4, 10, { cast: false, name: 'DropBolt' });
    box(ctx, darkMetal, lx - 0.16, y0 - 0.04, gz + 0.16, 0.32, 0.1, 0.32, { cast: false, name: 'DropBoltSocket' });
  };
  const bars = (gx: number, gw: number, gz: number, step = 0.55, mat2: THREE.Material = metal) => {
    for (let px = gx + 0.5; px < gx + gw - 0.32; px += step) {
      box(ctx, mat2, px, y0 + 0.36, gz + 0.03, 0.1, h - 0.68, 0.1, {
        cast: false,
        name: 'GateBar',
      });
    }
  };
  const kickplate = (gx: number, gw: number, gz: number, mat2: THREE.Material = darkMetal) => {
    box(ctx, mat2, gx + 0.34, y0 + 0.36, gz + 0.02, gw - 0.68, Math.min(1.5, h * 0.24), 0.09, {
      cast: false,
      name: 'Kickplate',
    });
  };
  const trackAndRollers = (gx: number, gw: number, gz: number) => {
    box(ctx, darkMetal, gx - 0.4, y0 - 0.06, gz - 0.16, gw + 0.8, 0.14, 0.5, {
      cast: false,
      name: 'SlidingTrack',
    });
    for (const rx of [gx + gw * 0.18, gx + gw * 0.82]) {
      const roller = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.14, 16),
        darkMetal
      );
      roller.rotation.x = Math.PI / 2;
      roller.position.set(rx, y0 + 0.2, gz + 0.1);
      roller.name = 'GateRoller';
      addObj(ctx, roller);
      box(ctx, darkMetal, rx - 0.08, y0 + 0.2, gz + 0.22, 0.16, 0.62, 0.1, { cast: false, name: 'RollerBracket' });
    }
    for (const ex of [gx - 0.42, gx + gw + 0.18]) {
      box(ctx, darkMetal, ex, y0 + 0.08, gz - 0.12, 0.24, 0.42, 0.42, { cast: false, name: 'TrackEndStop' });
    }
    for (let bx = gx + 0.6; bx < gx + gw - 0.3; bx += 2.2) {
      cylinder(ctx, flatMat(ctx, '#6B7280', 0.35, 0.85), bx, y0 + 0.08, gz + 0.12, 0.045, 0.045, 0.08, 8, { cast: false, name: 'TrackBolt' });
    }
  };

  if (k === 'laser-cut-jaali-gate') {
    frameGate(x0, w, z, darkMetal);
    const kickH = Math.min(1.5, h * 0.24);
    for (const leafX of [x0 + 0.36, x0 + w / 2 + 0.14]) {
      const leafW = w / 2 - 0.5;
      // No backing plate: laser-cut gaps are genuinely see-through.
      perforatedPanel(ctx, leafX, y0 + 0.36 + kickH, z + 0.02, leafW, h - 0.72 - kickH, 'diamond', '#4A5568', '#4A5568', 0.16);
    }
    box(ctx, darkMetal, x0 + w / 2 - 0.11, y0, z + 0.04, 0.22, h, 0.2, { name: 'MeetingStile' });
    kickplate(x0, w, z + 0.1);
    gateLock(x0 + w / 2 + 0.45, z);
    return;
  }
  if (k === 'corrugated-sheet-gate') {
    frameGate(x0, w, z, darkMetal);
    const sheet = flatMat(ctx, customColor(el, '#AEB6BF'), 0.5, 0.55);
    box(ctx, sheet, x0 + 0.34, y0 + 0.36, z + 0.02, w - 0.68, h - 0.68, 0.05, { name: 'CorrugatedSheet' });
    // Real ribbed profile: raised strips proud of the sheet (2D ribs).
    for (let rx = x0 + 0.55; rx < x0 + w - 0.55; rx += 0.42) {
      box(ctx, sheet, rx, y0 + 0.36, z + 0.07, 0.2, h - 0.68, 0.12, { cast: false, name: 'CorrugatedRib' });
    }
    box(ctx, darkMetal, x0 + 0.3, y0 + h * 0.52, z + 0.14, w - 0.6, 0.18, 0.08, {
      cast: false,
      name: 'StiffenerBar',
    });
    box(ctx, darkMetal, x0 + w / 2 - 0.1, y0, z + 0.06, 0.2, h, 0.16, { name: 'MeetingStile' });
    gateLock(x0 + w / 2 + 0.45, z);
    return;
  }
  if (k === 'mesh-gate') {
    frameGate(x0, w, z, darkMetal);
    perforatedPanel(ctx, x0 + 0.34, y0 + 0.36, z + 0.02, w - 0.68, h - 0.68, 'mesh', '#C7CED8', '#C7CED8', 0.1);
    box(ctx, darkMetal, x0 + 0.3, y0 + h * 0.52, z + 0.12, w - 0.6, 0.16, 0.08, {
      cast: false,
      name: 'BraceBar',
    });
    box(ctx, darkMetal, x0 + w / 2 - 0.1, y0, z + 0.05, 0.2, h, 0.16, { name: 'MeetingStile' });
    gateLock(x0 + w / 2 + 0.45, z);
    return;
  }
  if (k === 'arched-top-gate' || k === 'royal-double-swing-gate') {
    // Curved arched crown: bars trimmed to the arch + arched top rail.
    const archH = Math.min(1.5, h * 0.22);
    const springY = y0 + h - archH;
    box(ctx, darkMetal, x0, y0, z, 0.34, h - archH * 0.4, 0.26, { name: 'GatePost' });
    box(ctx, darkMetal, x0 + w - 0.34, y0, z, 0.34, h - archH * 0.4, 0.26, { name: 'GatePost' });
    box(ctx, darkMetal, x0 + w / 2 - 0.13, y0, z + 0.02, 0.26, h, 0.22, { name: 'MeetingStile' });
    box(ctx, darkMetal, x0, y0 + 0.08, z, w, 0.3, 0.2, { name: 'GateBottomRail' });
    for (let px = x0 + 0.55; px < x0 + w - 0.4; px += 0.5) {
      // Per-leaf parabolic arch peaking at the meeting stile (2D).
      const leafT = px < x0 + w / 2 ? (px - x0) / (w / 2) : 1 - (px - x0 - w / 2) / (w / 2);
      const topAt = springY + leafT * leafT * (2 - leafT) * archH * 0.5 + leafT * archH * 0.5;
      box(ctx, darkMetal, px, y0 + 0.36, z + 0.04, 0.1, topAt - y0 - 0.4, 0.1, {
        cast: false,
        name: 'GateBar',
      });
      if (k === 'royal-double-swing-gate') {
        const spear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 4), darkMetal);
        spear.position.set(px + 0.05, topAt + 0.1, z + 0.09);
        spear.rotation.y = Math.PI / 4;
        spear.name = 'FinialSpear';
        addObj(ctx, spear);
      }
    }
    const seg = 14;
    for (let i = 0; i < seg; i++) {
      const t0 = i / seg;
      const t1 = (i + 1) / seg;
      const archAt = (t: number) => {
        const lt = t < 0.5 ? t * 2 : 1 - (t - 0.5) * 2;
        return springY + lt * lt * (2 - lt) * archH * 0.5 + lt * archH * 0.5;
      };
      barBetween(
        ctx,
        darkMetal,
        x0 + w * t0,
        archAt(t0),
        x0 + w * t1,
        archAt(t1),
        z + 0.02,
        0.2,
        0.16,
        'ArchedTopRail'
      );
    }
    kickplate(x0, w, z + 0.08);
    if (k === 'royal-double-swing-gate') {
      const ringCount = Math.max(3, Math.min(6, Math.round(w / 3)));
      for (let ri = 0; ri < ringCount; ri++) {
        const cx = x0 + (w * (ri + 0.5)) / ringCount;
        for (const dir of [-1, 1]) {
          const scroll = new THREE.Mesh(
            new THREE.TorusGeometry(0.42, 0.06, 8, 20, Math.PI * 1.45),
            darkMetal
          );
          scroll.position.set(cx + dir * 0.44, y0 + h * 0.52, z + 0.14);
          scroll.rotation.z = dir > 0 ? 0.4 : Math.PI - 0.4;
          scroll.name = 'Scrollwork';
          addObj(ctx, scroll);
        }
      }
      for (const hx of [x0 + w / 2 - 0.42, x0 + w / 2 + 0.42]) {
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), brass);
        knob.position.set(hx, y0 + h * 0.44, z + 0.3);
        knob.name = 'Handle';
        addObj(ctx, knob);
      }
    }
    return;
  }
  if (k === 'picket-gate') {
    // Pointed pickets rising above two backing rails.
    box(ctx, wood, x0, y0 + h * 0.68, z - 0.08, w, 0.24, 0.14, { name: 'BackingRail' });
    box(ctx, wood, x0, y0 + h * 0.24, z - 0.08, w, 0.24, 0.14, { name: 'BackingRail' });
    for (let px = x0 + 0.14; px < x0 + w - 0.2; px += 0.44) {
      box(ctx, vwood, px, y0 + 0.12, z, 0.2, h - 0.42, 0.11, { name: 'Picket' });
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 4), vwood);
      tip.position.set(px + 0.1, y0 + h - 0.12, z + 0.055);
      tip.rotation.y = Math.PI / 4;
      tip.scale.z = 0.4;
      tip.name = 'PicketTip';
      addObj(ctx, tip);
    }
    box(ctx, darkMetal, x0 + w / 2 - 0.07, y0, z + 0.12, 0.14, h, 0.1, {
      cast: false,
      name: 'MeetingSeam',
    });
    for (const px of [x0 - 0.14, x0 + w - 0.14]) {
      box(ctx, wood, px, y0, z - 0.1, 0.28, h + 0.15, 0.28, { name: 'PicketPost' });
      box(ctx, wood, px - 0.06, y0 + h + 0.15, z - 0.16, 0.4, 0.14, 0.4, { name: 'PicketPostCap' });
    }
    for (const hy of [y0 + h * 0.78, y0 + h * 0.22]) {
      box(ctx, darkMetal, x0 + 0.1, hy, z + 0.14, 0.95, 0.15, 0.06, { cast: false, name: 'StrapHinge' });
    }
    box(ctx, darkMetal, x0 + w - 0.85, y0 + h * 0.52, z + 0.16, 0.6, 0.12, 0.08, { cast: false, name: 'ThumbLatch' });
    return;
  }
  if (k === 'garden-gate') {
    // Timber planks + ledges + signature Z diagonal brace.
    for (let px = x0 + 0.14; px < x0 + w - 0.5; px += 0.66) {
      box(ctx, vwood, px, y0 + 0.12, z, 0.56, h - 0.24, 0.12, { name: 'GardenPlank' });
    }
    box(ctx, wood, x0 + 0.08, y0 + h - 0.62, z + 0.14, w - 0.16, 0.34, 0.1, { name: 'LedgeRail' });
    box(ctx, wood, x0 + 0.08, y0 + 0.3, z + 0.14, w - 0.16, 0.34, 0.1, { name: 'LedgeRail' });
    barBetween(ctx, wood, x0 + 0.35, y0 + 0.55, x0 + w - 0.35, y0 + h - 0.85, z + 0.16, 0.34, 0.09, 'ZBrace');
    for (const hy of [y0 + h * 0.78, y0 + h * 0.22]) {
      box(ctx, darkMetal, x0 + 0.06, hy, z + 0.2, 1.15, 0.16, 0.07, {
        cast: false,
        name: 'StrapHinge',
      });
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 8, 20), darkMetal);
    ring.position.set(x0 + w - 0.55, y0 + h * 0.52, z + 0.3);
    ring.name = 'ThumbRing';
    addObj(ctx, ring);
    return;
  }
  if (k === 'wooden-plank-gate') {
    frameGate(x0, w, z, darkMetal);
    for (let px = x0 + 0.42; px < x0 + w - 0.75; px += 0.68) {
      box(ctx, vwood, px, y0 + 0.36, z + 0.03, 0.58, h - 0.68, 0.12, { name: 'WoodPlank' });
    }
    for (const ry of [y0 + h * 0.3, y0 + h * 0.7]) {
      box(ctx, darkMetal, x0 + 0.34, ry, z + 0.17, w - 0.68, 0.22, 0.08, {
        cast: false,
        name: 'CrossBrace',
      });
      for (let bx = x0 + 0.75; bx < x0 + w - 0.6; bx += 0.68) {
        cylinder(ctx, darkMetal, bx, ry + 0.04, z + 0.26, 0.055, 0.055, 0.06, 10, { cast: false, name: 'BraceBolt' });
      }
    }
    box(ctx, darkMetal, x0 + w / 2 - 0.11, y0, z + 0.06, 0.22, h, 0.18, { name: 'MeetingStile' });
    gateLock(x0 + w / 2 + 0.45, z);
    return;
  }
  if (k === 'ms-wood-sliding-gate' || k === 'wood-steel-combo-gate') {
    frameGate(x0, w, z, darkMetal);
    if (k === 'ms-wood-sliding-gate') {
      // Horizontal wood plank panels in steel bays + track + guide + handle.
      const bayCount = Math.max(2, Math.min(5, Math.round(w / 3.2)));
      for (let b = 0; b < bayCount; b++) {
        const bx = x0 + (w * b) / bayCount;
        for (let py = y0 + 0.55; py < y0 + h - 0.65; py += 0.78) {
          box(ctx, wood, bx + 0.24, py, z + 0.04, w / bayCount - 0.48, 0.62, 0.12, { name: 'WoodPlankPanel' });
        }
        if (b > 0) box(ctx, darkMetal, bx - 0.1, y0, z + 0.08, 0.2, h, 0.16, { name: 'BayPost' });
      }
      box(ctx, darkMetal, x0 + 0.2, y0 + h + 0.12, z + 0.1, w - 0.4, 0.14, 0.18, { name: 'TopGuideBar' });
      trackAndRollers(x0, w, z);
      box(ctx, flatMat(ctx, '#B9C2CC', 0.32, 0.85), x0 + w - 0.72, y0 + h * 0.36, z + 0.3, 0.1, h * 0.3, 0.1, {
        cast: false,
        name: 'PullHandle',
      });
    } else {
      // Left leaf wood planks, right leaf steel bars.
      for (let px = x0 + 0.42; px < x0 + w / 2 - 0.55; px += 0.66) {
        box(ctx, vwood, px, y0 + 0.36, z + 0.03, 0.56, h - 0.68, 0.12, { name: 'WoodPlank' });
      }
      for (let bi = 0; bi < 5; bi++) {
        const bx = x0 + w / 2 + ((w / 2) * (bi + 0.5)) / 5;
        box(ctx, darkMetal, bx - 0.05, y0 + 0.36, z + 0.03, 0.1, h - 0.68, 0.1, { cast: false, name: 'GateBar' });
      }
      box(ctx, darkMetal, x0 + w / 2 - 0.11, y0, z + 0.04, 0.22, h, 0.2, { name: 'MeetingStile' });
    }
    return;
  }
  if (k === 'ms-designer-gate') {
    frameGate(x0, w, z, darkMetal);
    bars(x0, w, z, 0.52, darkMetal);
    // Central diamond designer motif.
    const dw = Math.min(w * 0.2, 1.7);
    const dh = Math.min(h * 0.3, 2.2);
    const cx = x0 + w / 2;
    const cy = y0 + h / 2;
    barBetween(ctx, brass, cx, cy + dh, cx + dw, cy, z + 0.16, 0.13, 0.09, 'DesignerDiamond');
    barBetween(ctx, brass, cx + dw, cy, cx, cy - dh, z + 0.16, 0.13, 0.09, 'DesignerDiamond');
    barBetween(ctx, brass, cx, cy - dh, cx - dw, cy, z + 0.16, 0.13, 0.09, 'DesignerDiamond');
    barBetween(ctx, brass, cx - dw, cy, cx, cy + dh, z + 0.16, 0.13, 0.09, 'DesignerDiamond');
    return;
  }
  if (k === 'sliding-gate' || k === 'telescopic-sliding-gate' || k === 'cantilever-gate') {
    if (k === 'telescopic-sliding-gate') {
      // Two overlapping leaves on dual tracks.
      frameGate(x0, w * 0.62, z + 0.34, darkMetal);
      bars(x0, w * 0.62, z + 0.34, 0.52, darkMetal);
      frameGate(x0 + w * 0.42, w * 0.58, z, darkMetal);
      bars(x0 + w * 0.42, w * 0.58, z, 0.52, darkMetal);
      trackAndRollers(x0, w * 0.62, z + 0.34);
      trackAndRollers(x0 + w * 0.42, w * 0.58, z);
      return;
    }
    if (k === 'cantilever-gate') {
      // Suspended span (70%) + diagonal-braced counterbalance tail (30%),
      // heavy bottom beam, NO ground track.
      const spanW = w * 0.7;
      frameGate(x0, spanW, z, darkMetal);
      bars(x0, spanW, z, 0.52, darkMetal);
      box(ctx, darkMetal, x0, y0 + 0.02, z - 0.08, w, 0.42, 0.4, { name: 'CantileverBeam' });
      const tailX = x0 + spanW;
      box(ctx, darkMetal, tailX, y0 + h - 0.3, z, w - spanW, 0.3, 0.2, { name: 'TailTopRail' });
      barBetween(ctx, darkMetal, tailX + 0.15, y0 + h - 0.45, x0 + w - 0.2, y0 + 0.45, z + 0.02, 0.16, 0.12, 'TailBrace');
      // Twin roller-carriage pedestals under the tail (defining feature).
      for (const px of [tailX + (w - spanW) * 0.3, tailX + (w - spanW) * 0.75]) {
        box(ctx, darkMetal, px - 0.32, y0 - 0.35, z - 0.22, 0.64, 0.55, 0.6, { name: 'RollerPedestal' });
        for (const rz of [z - 0.12, z + 0.14]) {
          const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 14), darkMetal);
          roller.rotation.x = Math.PI / 2;
          roller.position.set(px, y0 + 0.32, rz);
          roller.name = 'CarriageRoller';
          addObj(ctx, roller);
        }
      }
      box(ctx, darkMetal, x0 + w - 0.32, y0, z, 0.32, h, 0.24, { name: 'TailPost' });
      return;
    }
    frameGate(x0, w, z, darkMetal);
    bars(x0, w, z, 0.52, darkMetal);
    box(ctx, darkMetal, x0 + 0.3, y0 + h * 0.54, z + 0.12, w - 0.6, 0.16, 0.08, {
      cast: false,
      name: 'MidRail',
    });
    kickplate(x0, w, z + 0.06);
    trackAndRollers(x0, w, z);
    gateLock(x0 + w - 0.75, z);
    const guide = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 14), darkMetal);
    guide.rotation.x = Math.PI / 2;
    guide.position.set(x0 + w - 0.35, y0 + h - 0.55, z + 0.32);
    guide.name = 'TopGuideRoller';
    addObj(ctx, guide);
    return;
  }
  if (k === 'bi-fold-gate') {
    // 4 hinged leaves shown part-folded + kickplate + guide track.
    const leaves = 4;
    const leafW = w / leaves;
    for (let i = 0; i < leaves; i++) {
      const fold = i % 2 === 0 ? 0.55 : -0.55;
      // Frame-only leaf (stiles + rails + kickplate), bars see-through.
      const leafGroup = new THREE.Group();
      leafGroup.position.set(x0 + leafW * (i + 0.5), y0, z + Math.abs(fold) * 0.4);
      leafGroup.rotation.y = fold;
      (ctx.currentGroup ?? ctx.group).add(leafGroup);
      const savedGroup = ctx.currentGroup;
      ctx.currentGroup = leafGroup;
      box(ctx, darkMetal, -leafW / 2 + 0.07, 0, -0.07, 0.14, h, 0.14, { name: 'BiFoldStile' });
      box(ctx, darkMetal, leafW / 2 - 0.21, 0, -0.07, 0.14, h, 0.14, { name: 'BiFoldStile' });
      box(ctx, darkMetal, -leafW / 2 + 0.07, h - 0.3, -0.07, leafW - 0.14, 0.3, 0.14, { name: 'BiFoldRail' });
      box(ctx, darkMetal, -leafW / 2 + 0.07, 0.08, -0.07, leafW - 0.14, 0.3, 0.14, { name: 'BiFoldRail' });
      box(ctx, darkMetal, -leafW / 2 + 0.2, 0.38, -0.03, leafW - 0.4, Math.min(1.5, h * 0.24), 0.08, { cast: false, name: 'Kickplate' });
      ctx.currentGroup = savedGroup;
      for (let bx = -leafW / 2 + 0.45; bx < leafW / 2 - 0.25; bx += 0.5) {
        const bar = box(ctx, darkMetal, 0, 0, 0, 0.09, h - 0.85, 0.09, {
          cast: false,
          name: 'GateBar',
        });
        bar.position.set(
          x0 + leafW * (i + 0.5) + bx * Math.cos(fold),
          y0 + h / 2,
          z + Math.abs(fold) * 0.4 - bx * Math.sin(fold) + 0.1
        );
        bar.rotation.y = fold;
      }
    }
    trackAndRollers(x0, w, z + 0.2);
    return;
  }
  // Main / wicket / pedestrian / double-swing: framed bar gate with
  // centre meeting stile (double leaf), kickplate and handles.
  const doubleLeaf = k === 'main-gate' || k === 'double-swing-gate';
  frameGate(x0, w, z, darkMetal);
  if (k === 'pedestrian-wicket-gate') {
    for (let px = x0 + 0.5; px < x0 + w - 0.32; px += 0.52) {
      box(ctx, darkMetal, px, y0 + 0.36, z + 0.03, 0.1, h - 1.75, 0.1, { cast: false, name: 'GateBar' });
    }
  } else {
    bars(x0, w, z, 0.52, darkMetal);
  }
  if (k === 'pedestrian-wicket-gate') {
    // Designer slat header band + privacy kickplate.
    for (let sy = y0 + h - 1.25; sy < y0 + h - 0.45; sy += 0.3) {
      box(ctx, darkMetal, x0 + 0.34, sy, z + 0.14, w - 0.68, 0.17, 0.07, {
        cast: false,
        name: 'HeaderSlat',
      });
    }
    kickplate(x0, w, z + 0.06);
  } else {
    kickplate(x0, w, z + 0.06);
  }
  if (doubleLeaf) {
    box(ctx, darkMetal, x0 + w / 2 - 0.13, y0, z + 0.04, 0.26, h, 0.22, {
      name: 'MeetingStile',
    });
    if (k === 'double-swing-gate') {
      box(ctx, darkMetal, x0 + w / 2 - 0.24, y0, z - 0.04, 0.48, h, 0.3, { name: 'CentrePost' });
      box(ctx, darkMetal, x0 + 0.32, y0 + h * 0.44, z + 0.1, w - 0.64, 0.2, 0.1, { cast: false, name: 'LockRail' });
    }
    box(ctx, darkMetal, x0 + w / 2 - 0.2, y0 + h, z - 0.02, 0.4, 0.22, 0.34, {
      name: 'CentrePostCap',
    });
    for (const hx of [x0 + w / 2 - 0.45, x0 + w / 2 + 0.45]) {
      box(ctx, brass, hx - 0.05, y0 + h * 0.42, z + 0.28, 0.1, 0.85, 0.1, {
        cast: false,
        name: 'Handle',
      });
    }
  } else {
    box(ctx, brass, x0 + w - 0.68, y0 + h * 0.46, z + 0.26, 0.1, 0.7, 0.1, {
      cast: false,
      name: 'Handle',
    });
  }
  gateLock(doubleLeaf ? x0 + w / 2 + 0.62 : x0 + w - 0.85, z);
}

function buildStructural(ctx: BuildCtx, el: FacadeElement): void {
  const D = faceZFor(ctx, el); // setback-aware wall plane
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const depth = elementDepthFt(el);
  const k = el.kind;
  const color = customColor(el, DEFAULT_WALL_COLOR);
  const wall = wallMat(ctx, color, undefined, w, h);
  const trim = flatMat(ctx, SLAB_COLOR, 0.6);
  const z0 = D + 0.03; // proud of wall face — no coplanar faces

  if (k === 'round-column') {
    const r = w / 2;
    cylinder(ctx, wall, x0 + r, y0 + 0.3, D + depth / 2 + 0.1, r, r, h - 0.6, 20, {
      name: 'RoundColumn',
    });
    box(ctx, trim, x0 - 0.12, y0 + h - 0.32, z0, w + 0.24, 0.32, depth + 0.3, { name: 'Capital' });
    box(ctx, trim, x0 - 0.12, y0, z0, w + 0.24, 0.32, depth + 0.3, { name: 'ColumnBase' });
    return;
  }
  if (k === 'square-column' || k === 'pilaster') {
    box(ctx, wall, x0, y0 + 0.32, z0, w, h - 0.64, depth, { name: k === 'pilaster' ? 'Pilaster' : 'SquareColumn' });
    box(ctx, trim, x0 - 0.14, y0 + h - 0.34, z0, w + 0.28, 0.34, depth + 0.22, { name: 'Capital' });
    box(ctx, trim, x0 - 0.14, y0, z0, w + 0.28, 0.34, depth + 0.22, { name: 'ColumnBase' });
    box(ctx, flatMat(ctx, shadeHex(color, 0.62), 0.85), x0 - 0.06, y0 + h - 0.44, z0 + depth + 0.2, w + 0.12, 0.06, 0.05, { cast: false, name: 'CapitalDripGroove' });
    box(ctx, flatMat(ctx, shadeHex(color, 0.7), 0.9), x0 + w * 0.14, y0 + 0.62, z0 + depth, w * 0.72, 0.07, 0.05, { cast: false, name: 'ColumnPanelMoulding' });
    box(ctx, flatMat(ctx, shadeHex(color, 0.7), 0.9), x0 + w * 0.14, y0 + h - 0.72, z0 + depth, w * 0.72, 0.07, 0.05, { cast: false, name: 'ColumnPanelMoulding' });
    if (k === 'pilaster') {
      // Recessed panelled face with twin flute lines.
      const flute = flatMat(ctx, shadeHex(color, 0.72), 0.85);
      for (const fx of [0.36, 0.64]) {
        box(ctx, flute, x0 + w * fx - 0.04, y0 + 0.7, z0 + depth, 0.08, h - 1.4, 0.05, {
          cast: false,
          name: 'PilasterFlute',
        });
      }
    }
    return;
  }
  if (k === 'column-capital') {
    // Abacus slab + flared echinus bell + astragal ring + seat collar.
    box(ctx, trim, x0 - 0.16, y0 + h - 0.3, z0, w + 0.32, 0.3, depth + 0.36, { name: 'Abacus' });
    cylinder(ctx, wall, x0 + w / 2, y0 + h * 0.34, D + depth / 2 + 0.08, w * 0.52, w * 0.3, h * 0.42, 20, {
      name: 'Echinus',
    });
    cylinder(ctx, trim, x0 + w / 2, y0 + h * 0.26, D + depth / 2 + 0.08, w * 0.34, w * 0.34, 0.16, 20, {
      name: 'AstragalRing',
    });
    cylinder(ctx, wall, x0 + w / 2, y0, D + depth / 2 + 0.08, w * 0.3, w * 0.3, h * 0.26, 20, {
      name: 'SeatCollar',
    });
    return;
  }
  if (k === 'arch') {
    // Decorative arch frame: arch ring + inner reveal + keystone.
    // Hollow frame only — 2D arch is an open frame, no solid infill panel.
    extrudeShape(ctx, flatMat(ctx, shadeHex(color, 0.82), 0.85), archRingShape(w - 0.5, h - 0.25, 0.28), x0 + 0.25, y0, z0, 0.14, 'ArchReveal');
    extrudeShape(ctx, wall, archRingShape(w, h, Math.min(0.62, w * 0.16)), x0, y0, z0 + 0.12, depth, 'ArchFrame');
    const springY = y0 + Math.max(0, h - w / 2);
    box(ctx, trim, x0 - 0.08, springY - 0.16, z0 + 0.1, 0.78, 0.32, depth + 0.12, { name: 'Impost' });
    box(ctx, trim, x0 + w - 0.7, springY - 0.16, z0 + 0.1, 0.78, 0.32, depth + 0.12, { name: 'Impost' });
    box(ctx, trim, x0 + w / 2 - 0.26, y0 + h - 0.72, z0 + depth + 0.1, 0.52, 0.78, 0.16, {
      name: 'Keystone',
    });
    return;
  }
  if (k === 'sunshade-chajja') {
    // Sloped RCC chajja: tilted apron + fascia + drip groove + corbels.
    const slab = box(ctx, trim, x0, y0 + h - 0.42, D, w, 0.3, 2.0, { name: 'ChajjaSlab' });
    slab.rotation.x = 0.16;
    slab.position.y = y0 + h - 0.3;
    box(ctx, flatMat(ctx, shadeHex(SLAB_COLOR, 0.82), 0.7), x0, y0 + h - 0.78, D + 1.72, w, 0.34, 0.24, {
      name: 'ChajjaFascia',
    });
    for (const cx of [x0 + w * 0.12, x0 + w * 0.88]) {
      barBetween3D(ctx, trim, cx, y0, D + 0.1, cx, y0 + h - 0.55, D + 1.45, 0.3, 'ChajjaCorbel');
    }
    return;
  }
  if (k === 'cantilever-slab-projection' || k === 'cantilever-slab-leds') {
    // Deep slab with haunched underside sloping back to the wall root.
    box(ctx, trim, x0, y0 + h - 0.5, D, w, 0.5, 2.3, { name: 'CantileverSlab' });
    const haunch = box(ctx, flatMat(ctx, shadeHex(SLAB_COLOR, 0.88), 0.7), x0, y0, D, w, 0.34, 2.1, {
      name: 'HaunchedSoffit',
    });
    haunch.rotation.x = -0.34;
    haunch.position.set(x0 + w / 2, y0 + h - 0.78, D + 1.05);
    if (k === 'cantilever-slab-projection') {
      // Deep fascia + soffit ribs filling the element height (2D).
      box(ctx, wall, x0, y0 + h * 0.42, D + 2.02, w, h * 0.58 - 0.5, 0.28, { name: 'CantileverFascia' });
      for (let rx = x0 + 0.8; rx < x0 + w - 0.4; rx += 1.6) {
        box(ctx, flatMat(ctx, shadeHex(SLAB_COLOR, 0.85), 0.75), rx, y0 + 0.12, D + 0.25, 0.22, h * 0.42, 1.85, {
          cast: false, name: 'SoffitRib',
        });
      }
      box(ctx, trim, x0, y0, D, w, 0.3, 0.5, { name: 'RootBand' });
    }
    if (k === 'cantilever-slab-leds') {
      box(ctx, glowMat(ctx), x0 + 0.25, y0 + h - 0.62, D + 2.02, w - 0.5, 0.09, 0.12, {
        cast: false,
        name: 'LedStrip',
      });
      for (let px = x0 + w / 6; px < x0 + w - 0.3; px += w / 3) {
        cylinder(ctx, glowMat(ctx), px, y0 + h - 0.72, D + 1.5, 0.14, 0.2, 0.12, 12, {
          cast: false,
          name: 'LedSpot',
        });
      }
    }
    return;
  }
  if (k === 'vertical-ms-louver-fins') {
    const metal = flatMat(ctx, customColor(el, METAL_COLOR), 0.4, 0.7);
    box(ctx, metal, x0, y0 + h - 0.24, z0, w, 0.24, 0.95, { name: 'HeaderChannel' });
    box(ctx, metal, x0, y0, z0, w, 0.24, 0.95, { name: 'HeaderChannel' });
    for (let fx = x0 + 0.12; fx < x0 + w - 0.1; fx += 0.6) {
      box(ctx, metal, fx, y0 + 0.2, z0 + 0.06, 0.12, h - 0.4, 0.85, { name: 'LouverFin' });
    }
    return;
  }
  if (k === 'decorative-rafters') {
    const wood = texturedMat(ctx, 'wood', customColor(el, '#E8EDF3'), 0.6, h, 0.7);
    box(ctx, wood, x0, y0 + h - 0.34, z0, w, 0.34, 0.5, { name: 'RafterBeam' });
    for (let rx = x0 + 0.15; rx < x0 + w - 0.3; rx += 1.2) {
      box(ctx, wood, rx, y0, z0, 0.5, h - 0.3, 1.15, { name: 'RafterTail' });
    }
    return;
  }
  if (k === 'pergola') {
    const wood = texturedMat(ctx, 'wood', customColor(el, '#EAEFF5'), w, 0.5, 0.7);
    for (const px of [x0 + 0.2, x0 + w - 0.2]) {
      box(ctx, wood, px - 0.15, y0, D + 2.0, 0.3, h, 0.3, { name: 'PergolaPost' });
    }
    box(ctx, wood, x0, y0 + h - 0.62, D + 1.85, w, 0.34, 0.4, { name: 'PergolaBeam' });
    for (let sx = x0; sx < x0 + w; sx += 1.2) {
      box(ctx, wood, sx, y0 + h - 0.3, D, 0.55, 0.3, 2.5, { name: 'PergolaRafter' });
    }
    return;
  }
  if (k === 'plinth-steps') {
    // Three entrance steps rising to plinth level.
    const stepMat = texturedMat(ctx, 'stone', '#D8D2C4', w, 0.5, 0.85);
    const steps = 3;
    for (let i = 0; i < steps; i++) {
      const sh = (h * (i + 1)) / steps;
      box(ctx, stepMat, x0, y0, D + (steps - 1 - i) * 0.95, w, sh, 0.95, {
        name: 'PlinthStep',
      });
    }
    return;
  }
  if (k === 'horizontal-band' || k === 'continuous-lintel-band') {
    box(ctx, wall, x0, y0, z0, w, h, depth, { name: 'Band' });
    box(ctx, trim, x0, y0 + h - 0.16, z0, w, 0.16, depth + 0.16, { name: 'BandBevel' });
    box(ctx, flatMat(ctx, shadeHex(color, 0.6), 0.85), x0, y0 + 0.05, z0 + depth, w, 0.07, 0.05, {
      cast: false,
      name: 'DripGroove',
    });
    if (k === 'continuous-lintel-band') {
      // Control-joint ticks (2D lintel band rule).
      const joint = flatMat(ctx, shadeHex(color, 0.55), 0.9);
      for (let jx = x0 + 4; jx < x0 + w - 0.5; jx += 4) {
        box(ctx, joint, jx - 0.04, y0 + 0.1, z0 + depth, 0.08, h - 0.2, 0.05, {
          cast: false, name: 'ControlJoint',
        });
      }
    }
    return;
  }
  if (k === 'cornice' || k === 'architrave-band') {
    // Stepped moulding tiers, projecting further toward the top.
    const tiers = 3;
    for (let i = 0; i < tiers; i++) {
      const th2 = h / tiers;
      box(
        ctx,
        i === tiers - 1 ? trim : wall,
        x0 - i * 0.09,
        y0 + i * th2,
        z0,
        w + i * 0.18,
        th2,
        depth + i * 0.18,
        { name: 'CorniceTier' }
      );
    }
    box(ctx, flatMat(ctx, shadeHex(color, 0.58), 0.85), x0 + 0.08, y0 + 0.08, z0 + depth + 0.34, w - 0.16, 0.06, 0.05, { cast: false, name: 'CorniceDripGroove' });
    if (k === 'architrave-band') {
      // Returned ear end-caps.
      for (const ex of [x0, x0 + w - 0.3]) {
        box(ctx, trim, ex, y0, z0, 0.3, h, depth + 0.2, {
          name: 'ArchitraveEar',
        });
      }
    }
    return;
  }
  if (k === 'vertical-fin') {
    box(ctx, wall, x0, y0, z0, w, h, Math.max(depth, 0.9), { name: 'VerticalFin' });
    box(ctx, flatMat(ctx, shadeHex(color, 0.78), 0.8), x0 + w - 0.1, y0, z0 + Math.max(depth, 0.9), 0.1, h, 0.06, {
      cast: false,
      name: 'FinEdge',
    });
    box(ctx, trim, x0 - 0.04, y0 + h - 0.14, z0, w + 0.08, 0.14, Math.max(depth, 0.9) + 0.1, { cast: false, name: 'FinCap' });
    for (let gy = y0 + h / 4; gy < y0 + h - 0.4; gy += h / 4) {
      box(ctx, flatMat(ctx, shadeHex(color, 0.6), 0.85), x0 + 0.05, gy, z0 + Math.max(depth, 0.9), w - 0.1, 0.06, 0.05, { cast: false, name: 'FinJoint' });
    }
    return;
  }
  if (k === 'drop-wall') {
    // Panel hanging below a slab edge, with soffit shadow strip.
    box(ctx, wall, x0, y0, z0, w, h, depth, { name: 'DropWall' });
    box(ctx, flatMat(ctx, shadeHex(color, 0.62), 0.9), x0, y0 + h - 0.22, z0 + depth, w, 0.22, 0.05, {
      cast: false,
      name: 'SoffitShadow',
    });
    box(ctx, trim, x0, y0, z0, w, 0.18, depth + 0.14, { name: 'DropWallLip' });
    return;
  }
  if (k === 'wall-base-mass') {
    const m = claddingMatFor(ctx, el);
    box(ctx, m, x0, y0 + 0.3, z0, w, h - 0.3, Math.max(depth, 1.1), { name: 'WallBaseMass' });
    box(ctx, trim, x0 - 0.1, y0 + h - 0.24, z0, w + 0.2, 0.24, Math.max(depth, 1.1) + 0.24, {
      name: 'CopingTrim',
    });
    box(ctx, flatMat(ctx, shadeHex(color, 0.7), 0.9), x0, y0, z0, w, 0.3, Math.max(depth, 1.1) + 0.1, {
      name: 'BaseReveal',
    });
    return;
  }
  if (k === 'c-channel-box-band') {
    // Open-centre perimeter box frame wrapping a facade section.
    const band = Math.min(0.85, Math.min(w, h) * 0.16);
    const frameMat = flatMat(ctx, customColor(el, '#A6ABB0'), 0.55, 0.25);
    const fd = Math.max(depth, 0.85);
    box(ctx, frameMat, x0, y0 + h - band, z0, w, band, fd, { name: 'BoxBandTop' });
    box(ctx, frameMat, x0, y0, z0, w, band, fd, { name: 'BoxBandBottom' });
    box(ctx, frameMat, x0, y0 + band, z0, band, h - band * 2, fd, { name: 'BoxBandSide' });
    box(ctx, frameMat, x0 + w - band, y0 + band, z0, band, h - band * 2, fd, { name: 'BoxBandSide' });
    const inner = flatMat(ctx, shadeHex(color, 0.72), 0.7);
    box(ctx, inner, x0 + band, y0 + h - band - 0.16, z0 + fd - 0.2, w - band * 2, 0.16, 0.2, {
      cast: false,
      name: 'BoxBandSoffit',
    });
    return;
  }
  if (k === 'beam-projection' || k === 'drop-beam') {
    const beamMat = k === 'drop-beam'
      ? flatMat(ctx, customColor(el, '#9AA3AD'), 0.85)
      : wall;
    const beamDepth = k === 'drop-beam' ? depth + 0.75 : depth + 0.35;
    box(ctx, beamMat, x0, y0 + 0.34, z0, w, h - 0.34, beamDepth, { name: 'BeamFascia' });
    box(ctx, flatMat(ctx, shadeHex(color, 0.8), 0.85), x0, y0 + h - 0.18, z0 + depth + 0.35, w, 0.12, 0.05, {
      cast: false,
      name: 'SlabReveal',
    });
    for (const cx of [x0 + w * 0.08, x0 + w * 0.92]) {
      if (k === 'drop-beam') {
        // Stepped end corbels below the beam (2D).
        box(ctx, beamMat, cx - 0.3, y0, z0, 0.6, 0.34, beamDepth - 0.25, { name: 'SteppedCorbel' });
        box(ctx, beamMat, cx - 0.24, y0 + 0.34, z0, 0.48, 0.34, beamDepth - 0.1, { name: 'SteppedCorbel' });
      } else {
        barBetween3D(ctx, wall, cx, y0, z0 + 0.1, cx, y0 + 0.72, z0 + depth + 0.2, 0.42, 'BeamCorbel');
      }
    }
    return;
  }
  if (k === 'plinth-band') {
    const ashlar = texturedMat(ctx, 'stone', color, w, h, 0.9);
    box(ctx, ashlar, x0, y0 + 0.34, z0, w, h - 0.58, depth, { name: 'PlinthBand' });
    box(ctx, trim, x0 - 0.06, y0 + h - 0.26, z0, w + 0.12, 0.26, depth + 0.2, {
      name: 'PlinthCoping',
    });
    box(ctx, flatMat(ctx, shadeHex(color, 0.58), 0.95), x0, y0, z0, w, 0.34, depth + 0.08, {
      name: 'SkirtingToe',
    });
    return;
  }
  if (k === 'corner-pillar-groove') {
    box(ctx, wall, x0, y0 + 0.36, z0, w, h - 0.72, Math.max(depth, 0.85), { name: 'CornerPillar' });
    box(ctx, trim, x0 - 0.14, y0 + h - 0.38, z0, w + 0.28, 0.38, Math.max(depth, 0.85) + 0.24, { name: 'PillarCap' });
    box(ctx, trim, x0 - 0.14, y0, z0, w + 0.28, 0.36, Math.max(depth, 0.85) + 0.24, { name: 'PillarBase' });
    const groove = flatMat(ctx, shadeHex(color, 0.5), 0.9);
    for (const fx of [0.28, 0.5, 0.72]) {
      box(ctx, groove, x0 + w * fx - 0.05, y0 + 0.6, z0 + Math.max(depth, 0.85), 0.1, h - 1.2, 0.05, {
        cast: false,
        name: 'PillarGroove',
      });
    }
    return;
  }
  if (k === 'stone-quoin-corner') {
    // Alternating long/short rusticated quoin blocks up the corner.
    const stone = texturedMat(ctx, 'stone', customColor(el, '#D8C6A8'), 1.6, 0.8, 0.9);
    const rows = Math.max(3, Math.round(h / 0.95));
    for (let i = 0; i < rows; i++) {
      const bh = h / rows;
      const long = i % 2 === 0;
      box(ctx, stone, x0, y0 + i * bh + 0.04, z0, long ? w : w * 0.62, bh - 0.08, Math.max(depth, 0.5), {
        name: 'QuoinBlock',
      });
      box(ctx, stone, ctx.side === 'right' ? x0 : x0 + w - 0.42, y0 + i * bh + 0.04, z0, 0.42, bh - 0.08, Math.max(depth, 0.5) + (long ? 0.55 : 1.05), {
        name: 'QuoinReturn',
      });
    }
    return;
  }
  if (k === 'corner-column-cladding') {
    // Column wrap with corner fold, horizontal groove joints, capital band.
    const clad = claddingMatFor(ctx, el);
    box(ctx, clad, x0, y0, z0, w, h - 0.55, Math.max(depth, 0.55), { name: 'CornerColumnWrap' });
    box(ctx, clad, ctx.side === 'right' ? x0 : x0 + w - 0.4, y0, z0, 0.4, h - 0.55, Math.max(depth, 0.55) + 1.15, { name: 'CornerReturn' });
    const groove = flatMat(ctx, shadeHex(color, 0.55), 0.85);
    for (let gy = y0 + h / 5; gy < y0 + h - 0.8; gy += h / 5) {
      box(ctx, groove, x0 + 0.05, gy, z0 + Math.max(depth, 0.55), w - 0.1, 0.07, 0.05, {
        cast: false,
        name: 'GrooveJoint',
      });
    }
    box(ctx, trim, x0 - 0.12, y0 + h - 0.55, z0, w + 0.24, 0.55, Math.max(depth, 0.55) + 0.24, {
      name: 'CapitalBand',
    });
    return;
  }
  if (k === 'stepped-parapet-band') {
    // Three ascending steps across the width + flat coping line.
    for (let i = 0; i < 3; i++) {
      const sw = w / 3;
      const sh = h * (0.45 + i * 0.275);
      box(ctx, wall, x0 + i * sw, y0, z0, sw, sh, Math.max(depth, 0.55), {
        name: 'ParapetStep',
      });
      box(ctx, trim, x0 + i * sw - 0.05, y0 + sh - 0.16, z0, sw + 0.1, 0.16, Math.max(depth, 0.55) + 0.16, {
        name: 'StepCoping',
      });
    }
    return;
  }
  // Fallback (registry guard warns if a future kind lands here).
  box(ctx, wall, x0, y0, z0, w, h, depth, { name: 'Projection' });
}

function buildExtra(ctx: BuildCtx, el: FacadeElement): void {
  const D = ctx.depth;
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const k = el.kind;
  const color = customColor(el, DEFAULT_WALL_COLOR);
  const metal = flatMat(ctx, METAL_COLOR, 0.45, 0.7);
  const z0 = D + 0.03;

  if (k === 'rainwater-pipe') {
    // Downpipe with shoe bend, hopper head and fixing straps.
    cylinder(ctx, flatMat(ctx, color, 0.6, 0.2), x0 + w / 2, y0 + 0.55, D + 0.32, 0.17, 0.17, h - 0.9, 12, {
      name: 'Downpipe',
    });
    box(ctx, flatMat(ctx, shadeHex(color, 0.8), 0.65), x0 + w / 2 - 0.42, y0 + h - 0.75, D + 0.05, 0.84, 0.75, 0.62, {
      name: 'HopperHead',
    });
    const shoe = cylinder(ctx, flatMat(ctx, color, 0.6, 0.2), x0 + w / 2, y0 + 0.1, D + 0.55, 0.17, 0.17, 0.95, 12, {
      name: 'PipeShoe',
    });
    shoe.rotation.x = 0.7;
    shoe.position.set(x0 + w / 2, y0 + 0.38, D + 0.52);
    for (let sy = y0 + h * 0.28; sy < y0 + h - 1; sy += h * 0.28) {
      box(ctx, metal, x0 + w / 2 - 0.24, sy, D + 0.08, 0.48, 0.12, 0.42, {
        cast: false,
        name: 'PipeStrap',
      });
    }
    return;
  }
  if (k === 'exhaust-fan') {
    // Proper exhaust fan matching 2D: light outer frame ring, dark recessed
    // opening, concentric grille rings + radial spokes, centre hub cap.
    // Sits on the local surface (cladding-aware), never a plain black disc.
    const Fz = faceZFor(ctx, el);
    const cx = x0 + w / 2;
    const cy = y0 + h / 2;
    const R = Math.min(w, h) / 2;
    const frameCol = el.color && el.color !== '#FFFFFF' ? el.color : '#F1F5F9';
    const frameMat = flatMat(ctx, frameCol, 0.55, 0.15);
    const recessMat = flatMat(ctx, '#1F242B', 0.95);
    const grilleMat = flatMat(ctx, '#8A94A3', 0.45, 0.55);
    const hubMat = flatMat(ctx, '#374151', 0.55, 0.3);
    const recess = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.86, R * 0.86, 0.1, 32), recessMat);
    recess.rotation.x = Math.PI / 2;
    recess.position.set(cx, cy, Fz + 0.06);
    recess.name = 'FanRecess';
    addObj(ctx, recess);
    const bladeMat = flatMat(ctx, '#4B5563', 0.7, 0.2);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const blade = box(ctx, bladeMat, cx - R * 0.16, cy - R * 0.42, Fz + 0.12, R * 0.34, R * 0.62, 0.04, { cast: false, name: 'FanBlade' });
      blade.position.set(cx + Math.cos(a) * R * 0.42, cy + Math.sin(a) * R * 0.42, Fz + 0.14);
      blade.rotation.z = a + 0.7;
    }
    for (const ratio of [0.78, 0.56, 0.36]) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(R * 0.86 * ratio, Math.max(0.025, R * 0.035), 8, 40),
        grilleMat
      );
      ring.position.set(cx, cy, Fz + 0.22);
      ring.castShadow = false;
      ring.name = 'FanGrilleRing';
      addObj(ctx, ring);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const spoke = box(ctx, grilleMat, cx, cy, Fz + 0.2, R * 0.86, Math.max(0.04, R * 0.05), 0.04, { cast: false, name: 'FanSpoke' });
      spoke.position.set(cx + Math.cos(a) * R * 0.43, cy + Math.sin(a) * R * 0.43, Fz + 0.22);
      spoke.rotation.z = a;
    }
    const frame = new THREE.Mesh(new THREE.TorusGeometry(R * 0.93, R * 0.09, 12, 44), frameMat);
    frame.position.set(cx, cy, Fz + 0.16);
    frame.castShadow = true;
    frame.name = 'FanFrameRing';
    addObj(ctx, frame);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.2, R * 0.2, 0.16, 24), hubMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(cx, cy, Fz + 0.22);
    hub.name = 'FanHub';
    addObj(ctx, hub);
    return;
  }
  if (k === 'ac-outdoor-unit') {
    // Stage 5 upgrade: colour-aware cabinet on the local surface (wall or
    // cladding face), top lid, fan blades + spokes, service panel with
    // valve caps, refrigerant pipe pair, wall plates + bracket struts.
    const Fz = faceZFor(ctx, el);
    const bodyCol = customColor(el, '#EDE6D6');
    const body = flatMat(ctx, bodyCol, 0.6, 0.2);
    const shade = flatMat(ctx, shadeHex(bodyCol, 0.82), 0.65, 0.2);
    const bracketH = Math.min(0.42, h * 0.16);
    const boxY = y0 + bracketH;
    const boxH = Math.max(0.5, h - bracketH);
    const bodyZ = Fz + 0.22;
    const bodyD = 1.02;
    const frontZ = bodyZ + bodyD;
    // Cabinet + top lid overhang + bottom seam
    box(ctx, body, x0, boxY, bodyZ, w, boxH, bodyD, { name: 'AcUnit' });
    box(ctx, shade, x0 - 0.05, boxY + boxH - 0.14, bodyZ - 0.04, w + 0.1, 0.16, bodyD + 0.1, { name: 'AcTopLid' });
    box(ctx, shade, x0, boxY + 0.02, frontZ - 0.03, w, 0.07, 0.05, { cast: false, name: 'AcBottomSeam' });
    // Fan: recess, 3 blades, guard rings + spokes, hub (2D fan centre)
    const fanCx = x0 + w * 0.34;
    const fanCy = boxY + boxH * 0.5;
    const acR = Math.min(w * 0.27, boxH * 0.4);
    const acRecess = new THREE.Mesh(new THREE.CylinderGeometry(acR, acR, 0.08, 28), flatMat(ctx, '#2B3138', 0.9));
    acRecess.rotation.x = Math.PI / 2;
    acRecess.position.set(fanCx, fanCy, frontZ + 0.02);
    acRecess.name = 'AcFanRecess';
    addObj(ctx, acRecess);
    const bladeMat = flatMat(ctx, '#4B5563', 0.7, 0.25);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const blade = box(ctx, bladeMat, fanCx - acR * 0.2, fanCy - acR * 0.55, frontZ + 0.05, acR * 0.42, acR * 0.85, 0.04, { cast: false, name: 'AcFanBlade' });
      blade.position.set(fanCx + Math.cos(a) * acR * 0.48, fanCy + Math.sin(a) * acR * 0.48, frontZ + 0.07);
      blade.rotation.z = a + 0.65;
    }
    for (const ratio of [0.82, 0.58, 0.34]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(acR * ratio, 0.028, 8, 36), flatMat(ctx, '#7C8794', 0.5, 0.4));
      ring.position.set(fanCx, fanCy, frontZ + 0.12);
      ring.castShadow = false;
      ring.name = 'AcGrilleRing';
      addObj(ctx, ring);
    }
    for (const deg of [0, 45, 90, 135]) {
      const a = (deg * Math.PI) / 180;
      barBetween(ctx, flatMat(ctx, '#7C8794', 0.5, 0.4), fanCx - Math.cos(a) * acR, fanCy - Math.sin(a) * acR, fanCx + Math.cos(a) * acR, fanCy + Math.sin(a) * acR, frontZ + 0.12, 0.045, 0.04, 'AcGrilleSpoke');
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(acR * 0.2, acR * 0.2, 0.14, 20), shade);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(fanCx, fanCy, frontZ + 0.1);
    hub.name = 'AcFanHub';
    addObj(ctx, hub);
    // Service panel: seam, rating plate, intake slots, valve caps
    box(ctx, shade, x0 + w * 0.68, boxY + 0.06, frontZ - 0.02, 0.05, boxH - 0.24, 0.05, { cast: false, name: 'AcServiceSeam' });
    box(ctx, shade, x0 + w * 0.74, boxY + boxH * 0.72, frontZ, w * 0.2, boxH * 0.14, 0.04, { cast: false, name: 'AcRatingPlate' });
    for (let i = 0; i < 3; i++) {
      box(ctx, flatMat(ctx, '#6B7280', 0.6, 0.3), x0 + w * 0.74, boxY + boxH * (0.42 + i * 0.1), frontZ, w * 0.2, 0.05, 0.04, { cast: false, name: 'AcIntakeSlot' });
    }
    for (const fx of [0.78, 0.9]) {
      const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 14), metal);
      valve.rotation.x = Math.PI / 2;
      valve.position.set(x0 + w * fx, boxY + 0.2, frontZ + 0.05);
      valve.name = 'AcValveCap';
      addObj(ctx, valve);
    }
    // Side coil fins on the right return face
    for (let i = 0; i < 5; i++) {
      box(ctx, shade, x0 + w - 0.03, boxY + boxH * (0.16 + i * 0.16), bodyZ + 0.14, 0.05, 0.06, bodyD - 0.28, { cast: false, name: 'AcCoilFin' });
    }
    // Refrigerant pipe pair + drain dropping to the wall
    barBetween3D(ctx, metal, x0 + w - 0.12, boxY + 0.24, frontZ - 0.2, x0 + w + 0.16, y0 + 0.12, Fz + 0.3, 0.09, 'AcRefrigerantPipe');
    barBetween3D(ctx, flatMat(ctx, '#C9C2B2', 0.8), x0 + w - 0.24, boxY + 0.16, frontZ - 0.3, x0 + w + 0.05, y0 + 0.06, Fz + 0.2, 0.07, 'AcDrainPipe');
    // Wall plates, L-brackets, diagonal struts, feet pads, bolts
    for (const bx of [x0 + w * 0.14, x0 + w * 0.86]) {
      box(ctx, metal, bx - 0.16, y0 + 0.04, Fz + 0.02, 0.32, bracketH + 0.34, 0.08, { name: 'AcWallPlate' });
      box(ctx, metal, bx - 0.07, y0 + bracketH - 0.08, Fz + 0.06, 0.14, 0.1, bodyD + 0.18, { name: 'AcBracketArm' });
      barBetween3D(ctx, metal, bx, y0 + 0.06, Fz + 0.12, bx, y0 + bracketH - 0.04, frontZ - 0.14, 0.11, 'AcBracket');
      box(ctx, flatMat(ctx, '#2B2620', 0.9), bx - 0.18, boxY - 0.07, bodyZ + 0.24, 0.36, 0.08, 0.6, { cast: false, name: 'AcFootPad' });
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 10), flatMat(ctx, '#B9C2CC', 0.4, 0.7));
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(bx, y0 + bracketH * 0.55, Fz + 0.13);
      bolt.name = 'AcBracketBolt';
      addObj(ctx, bolt);
    }
    return;
  }
  if (k === 'ac-grill-enclosure') {
    // Louvered MS enclosure hiding the unit: slat front + side panels + top.
    box(ctx, flatMat(ctx, '#D7DBDE', 0.65, 0.2), x0 + 0.25, y0 + 0.3, D + 0.2, w - 0.5, h - 0.75, 0.95, {
      name: 'AcUnitBehindGrill',
    });
    louverPanel(ctx, x0, y0 + 0.18, D + 1.3, w, h - 0.36, customColor(el, '#9AA3AD'), 0.16);
    for (const sx of [x0, x0 + w - 0.12]) for (let sy = y0 + 0.45; sy < y0 + h - 0.3; sy += 0.42) box(ctx, flatMat(ctx, customColor(el, '#9AA3AD'), 0.6, 0.35), sx, sy, D + 0.15, 0.12, 0.07, 1.2, { cast: false, name: 'GrillSideBlade' });
    box(ctx, metal, x0 - 0.06, y0 + h - 0.2, D + 0.08, w + 0.12, 0.2, 1.42, { name: 'GrillTop' });
    return;
  }
  if (k === 'cctv-camera') {
    // Bullet camera on a wall bracket: mount plate, arm, body, lens hood.
    box(ctx, flatMat(ctx, '#E8EDF3', 0.55), x0 + w / 2 - 0.22, y0 + h * 0.55, D + 0.03, 0.44, 0.7, 0.14, {
      name: 'CameraMount',
    });
    barBetween3D(ctx, metal, x0 + w / 2, y0 + h * 0.72, D + 0.15, x0 + w / 2, y0 + h * 0.5, D + 0.85, 0.11, 'CameraArm');
    const body = cylinder(ctx, flatMat(ctx, '#F1F5F9', 0.5, 0.1), x0 + w / 2, y0 + h * 0.3, D + 0.95, 0.21, 0.24, 0.95, 14, {
      name: 'CameraBody',
    });
    body.rotation.x = Math.PI / 2.35;
    body.position.set(x0 + w / 2, y0 + h * 0.42, D + 1.0);
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.08, 16),
      flatMat(ctx, '#14181E', 0.35, 0.4)
    );
    lens.rotation.x = Math.PI / 2.35;
    lens.position.set(x0 + w / 2, y0 + h * 0.42 - 0.3, D + 1.42);
    lens.name = 'CameraLens';
    addObj(ctx, lens);
    return;
  }
  if (k === 'wall-light') {
    // Square housing + glowing square lens (2D fixture).
    box(ctx, flatMat(ctx, customColor(el, '#F4F6F9'), 0.55, 0.3), x0 + w * 0.14, y0 + h * 0.14, D + 0.05, w * 0.72, h * 0.72, 0.42, { name: 'LightHousing' });
    box(ctx, glowMat(ctx), x0 + w * 0.26, y0 + h * 0.26, D + 0.47, w * 0.48, h * 0.48, 0.08, {
      cast: false, name: 'LightLens',
    });
    return;
  }
  if (k === 'up-down-light') {
    // Twin-cone cylinder sconce: up and down glow apertures.
    box(ctx, metal, x0 + w / 2 - 0.3, y0 + h * 0.42, D + 0.03, 0.6, h * 0.16, 0.3, { name: 'SconceMount' });
    cylinder(ctx, flatMat(ctx, '#2F3644', 0.45, 0.7), x0 + w / 2, y0 + h * 0.18, D + 0.48, 0.24, 0.24, h * 0.64, 16, {
      name: 'SconceBody',
    });
    cylinder(ctx, glowMat(ctx), x0 + w / 2, y0 + h * 0.82, D + 0.48, 0.19, 0.19, 0.07, 16, {
      cast: false,
      name: 'UpGlow',
    });
    cylinder(ctx, glowMat(ctx), x0 + w / 2, y0 + h * 0.12, D + 0.48, 0.19, 0.19, 0.07, 16, {
      cast: false,
      name: 'DownGlow',
    });
    return;
  }
  if (k === 'concealed-light') {
    // Recessed cove strip: shadow channel + glowing LED line.
    box(ctx, flatMat(ctx, shadeHex(color, 0.7), 0.9), x0, y0 + h * 0.3, z0, w, h * 0.4, 0.3, {
      name: 'CoveChannel',
    });
    box(ctx, glowMat(ctx), x0 + 0.12, y0 + h * 0.44, z0 + 0.3, w - 0.24, 0.1, 0.07, {
      cast: false,
      name: 'LedStrip',
    });
    return;
  }
  if (k === 'balcony-ceiling-light') {
    // Ceiling disc downlight on a stem.
    cylinder(ctx, metal, x0 + w / 2, y0 + h - 0.35, D + 0.8, 0.07, 0.07, 0.35, 10, { name: 'Stem' });
    cylinder(ctx, flatMat(ctx, '#F1F5F9', 0.55), x0 + w / 2, y0 + h - 0.62, D + 0.8, 0.52, 0.34, 0.3, 18, {
      name: 'CeilingDisc',
    });
    cylinder(ctx, glowMat(ctx), x0 + w / 2, y0 + h - 0.7, D + 0.8, 0.4, 0.4, 0.08, 18, {
      cast: false,
      name: 'DownGlow',
    });
    return;
  }
  if (k === 'nameplate-plaque' || k === 'house-number-plaque') {
    // Stone/wood plaque on standoff studs, engraved text lines / numerals.
    const plaqueCol = k === 'house-number-plaque' ? '#2B2F36' : customColor(el, '#8A6B4A');
    const plaqueMat =
      k === 'house-number-plaque'
        ? flatMat(ctx, plaqueCol, 0.45, 0.4)
        : texturedMat(ctx, 'wood', plaqueCol, w, h, 0.65);
    box(ctx, plaqueMat, x0, y0, D + 0.16, w, h, 0.16, { name: 'Plaque' });
    const stud = flatMat(ctx, '#B9C2CC', 0.35, 0.85);
    for (const [sx, sy] of [
      [x0 + 0.22, y0 + h - 0.22],
      [x0 + w - 0.22, y0 + h - 0.22],
      [x0 + 0.22, y0 + 0.22],
      [x0 + w - 0.22, y0 + 0.22],
    ]) {
      const s2 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 10), stud);
      s2.rotation.x = Math.PI / 2;
      s2.position.set(sx, sy, D + 0.36);
      s2.name = 'StandoffStud';
      addObj(ctx, s2);
    }
    const engrave = flatMat(ctx, k === 'house-number-plaque' ? '#E8C87A' : '#F2E8D5', 0.6);
    if (k === 'house-number-plaque') {
      // Two bold numeral strokes.
      box(ctx, engrave, x0 + w * 0.3, y0 + h * 0.28, D + 0.32, 0.16, h * 0.44, 0.05, { cast: false, name: 'Numeral' });
      box(ctx, engrave, x0 + w * 0.56, y0 + h * 0.28, D + 0.32, w * 0.2, 0.16, 0.05, { cast: false, name: 'Numeral' });
      box(ctx, engrave, x0 + w * 0.56, y0 + h * 0.48, D + 0.32, w * 0.2, 0.14, 0.05, { cast: false, name: 'Numeral' });
      box(ctx, engrave, x0 + w * 0.56, y0 + h * 0.66, D + 0.32, w * 0.2, 0.14, 0.05, { cast: false, name: 'Numeral' });
    } else {
      for (let i = 0; i < 3; i++) {
        box(ctx, engrave, x0 + w * 0.18, y0 + h * (0.68 - i * 0.22), D + 0.32, w * (0.64 - i * 0.12), 0.09, 0.05, {
          cast: false,
          name: 'EngravedLine',
        });
      }
    }
    return;
  }
  if (k === 'planter-box' || k === 'wall-mounted-planter') {
    const potMat = texturedMat(ctx, 'terracotta', '#B55D45', w, h, 0.9);
    if (k === 'wall-mounted-planter') {
      // Single terracotta trough on wall brackets + foliage (2D).
      const troughMat = texturedMat(ctx, 'terracotta', customColor(el, '#B55D45'), w, h, 0.9);
      box(ctx, troughMat, x0, y0 + h * 0.18, D + 0.25, w, h * 0.42, 0.95, { name: 'WallTrough' });
      box(ctx, flatMat(ctx, '#4A3826', 1), x0 + 0.12, y0 + h * 0.6, D + 0.37, w - 0.24, 0.12, 0.71, {
        cast: false, name: 'Soil',
      });
      for (const bx of [x0 + w * 0.15, x0 + w * 0.85]) {
        barBetween3D(ctx, metal, bx, y0 + h * 0.02, D + 0.1, bx, y0 + h * 0.3, D + 0.95, 0.09, 'TroughBracket');
      }
      for (let px = x0 + 0.7; px < x0 + w - 0.4; px += 1.3) {
        shrub(ctx, px, y0 + h * 0.82, D + 0.72, 0.58);
      }
    } else {
      box(ctx, potMat, x0, y0, z0 + 0.2, w, h * 0.72, 1.25, { name: 'PlanterBox' });
      box(ctx, flatMat(ctx, '#4A3826', 1), x0 + 0.14, y0 + h * 0.72, z0 + 0.34, w - 0.28, 0.14, 0.97, {
        cast: false,
        name: 'Soil',
      });
      for (let px = x0 + 0.7; px < x0 + w - 0.4; px += 1.35) {
        shrub(ctx, px, y0 + h * 0.72 + 0.5, z0 + 0.82, 0.6);
      }
    }
    return;
  }
  if (k === 'guard-room') {
    // Security cabin: glazed band, door, overhanging roof, plinth.
    const roomD = 4.2;
    box(ctx, wallMat(ctx, color, undefined, w, h), x0, y0 + 0.4, D - 0.6, w, h - 1.0, roomD, {
      name: 'GuardRoom',
    });
    box(ctx, flatMat(ctx, '#3A3F47', 0.65), x0 - 0.4, y0 + h - 0.6, D - 1.0, w + 0.8, 0.4, roomD + 0.8, {
      name: 'GuardRoofSlab',
    });
    box(ctx, flatMat(ctx, shadeHex(color, 0.75), 0.9), x0 - 0.15, y0, D - 0.75, w + 0.3, 0.4, roomD + 0.3, {
      name: 'Plinth',
    });
    const frontZ = D - 0.6 + roomD;
    const doorW = Math.min(2.6, w * 0.3);
    box(ctx, flatMat(ctx, '#E8EDF3', 0.65), x0 + 0.35, y0 + 0.4, frontZ + 0.04, doorW, h - 2.2, 0.15, {
      name: 'GuardDoor',
    });
    box(ctx, glassMat(ctx), x0 + 0.35 + doorW * 0.18, y0 + h * 0.52, frontZ + 0.19, doorW * 0.64, h * 0.26, 0.06, {
      cast: false, name: 'GuardDoorGlass',
    });
    const winX = x0 + 0.35 + doorW + 0.4;
    const winW = Math.max(1.2, x0 + w - 0.35 - winX);
    box(ctx, glassMat(ctx), winX, y0 + h * 0.52, frontZ + 0.03, winW, h * 0.3, 0.1, {
      cast: false,
      name: 'GuardWindow',
    });
    box(ctx, flatMat(ctx, FRAME_COLOR, 0.55), winX + winW / 2 - 0.06, y0 + h * 0.52, frontZ + 0.1, 0.12, h * 0.3, 0.07, {
      cast: false,
      name: 'WindowMullion',
    });
    return;
  }
  if (k === 'car-porch' || k === 'parking-shed') {
    // Open canopy on posts; shed gets a sloped sheet roof + back panel.
    const post = flatMat(ctx, METAL_COLOR, 0.5, 0.6);
    const canopyD = 7.2;
    for (const [px, pz] of [
      [x0 + 0.3, D + canopyD],
      [x0 + w - 0.3, D + canopyD],
    ]) {
      box(ctx, post, px - 0.17, y0, pz - 0.17, 0.34, h, 0.34, { name: 'PorchPost' });
    }
    if (k === 'car-porch') {
      box(ctx, flatMat(ctx, SLAB_COLOR, 0.6), x0 - 0.35, y0 + h - 0.42, D - 0.2, w + 0.7, 0.42, canopyD + 0.7, {
        name: 'PorchSlab',
      });
      box(ctx, glowMat(ctx), x0 + w / 2 - 1.4, y0 + h - 0.12, D + canopyD / 2, 2.8, 0.1, 0.5, {
        cast: false,
        name: 'PorchLight',
      });
    } else {
      const sheet = texturedMat(ctx, 'corrugated', customColor(el, '#AEB6BF'), w, 3, 0.5);
      const roof = box(ctx, sheet, x0, y0 + h, D - 0.2, w, 0.16, canopyD + 0.6, {
        name: 'ShedRoof',
      });
      roof.rotation.z = 0.1; // slope across width (2D)
      roof.position.set(x0 + w / 2, y0 + h + 0.25, D + canopyD / 2);
      // Open shed — no back panel in 2D.
    }
    return;
  }
  if (k === 'letter-box') {
    // Wall letter box: sloped lid, mail slot flap, retrieval door + lock.
    const bodyMat = flatMat(ctx, customColor(el, '#3E4A56'), 0.5, 0.5);
    box(ctx, bodyMat, x0, y0, D + 0.18, w, h, 0.85, { name: 'LetterBox' });
    const lid = box(ctx, flatMat(ctx, shadeHex(customColor(el, '#3E4A56'), 1.15), 0.5, 0.5), x0 - 0.08, y0 + h, D + 0.12, w + 0.16, 0.14, 1.0, {
      name: 'LetterBoxLid',
    });
    lid.rotation.x = 0.22;
    box(ctx, flatMat(ctx, '#14181E', 0.7), x0 + w * 0.16, y0 + h * 0.76, D + 1.03, w * 0.68, 0.16, 0.06, {
      cast: false,
      name: 'MailSlot',
    });
    box(ctx, flatMat(ctx, shadeHex(customColor(el, '#3E4A56'), 0.82), 0.55, 0.5), x0 + w * 0.14, y0 + h * 0.14, D + 1.03, w * 0.72, h * 0.48, 0.06, {
      cast: false,
      name: 'RetrievalDoor',
    });
    const lock = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12),
      flatMat(ctx, '#B9C2CC', 0.35, 0.85)
    );
    lock.rotation.x = Math.PI / 2;
    lock.position.set(x0 + w / 2, y0 + h * 0.52, D + 1.1);
    lock.name = 'Lock';
    addObj(ctx, lock);
    return;
  }
  if (k === 'electrical-meter-box') {
    // Meter cabinet: glazed dial window, door seam, conduit drops, vents.
    const cabMat = flatMat(ctx, '#8A919C', 0.55, 0.4);
    box(ctx, cabMat, x0, y0, D + 0.14, w, h, 0.62, { name: 'MeterCabinet' });
    box(ctx, flatMat(ctx, '#F4F6F8', 0.6), x0 + w * 0.2, y0 + h * 0.58, D + 0.76, w * 0.6, h * 0.3, 0.06, {
      cast: false,
      name: 'MeterDial',
    });
    const dial = new THREE.Mesh(
      new THREE.CylinderGeometry(Math.min(w, h) * 0.16, Math.min(w, h) * 0.16, 0.05, 20),
      flatMat(ctx, '#2B3138', 0.6)
    );
    dial.rotation.x = Math.PI / 2;
    dial.position.set(x0 + w / 2, y0 + h * 0.73, D + 0.82);
    dial.name = 'DialFace';
    addObj(ctx, dial);
    box(ctx, flatMat(ctx, '#5B6572', 0.6), x0 + w * 0.12, y0 + h * 0.14, D + 0.76, w * 0.76, h * 0.34, 0.05, {
      cast: false,
      name: 'CabinetDoor',
    });
    box(ctx, flatMat(ctx, shadeHex('#8A919C', 0.8), 0.55, 0.4), x0 - 0.1, y0 + h - 0.22, D + 0.06, w + 0.2, 0.22, 0.86, { name: 'MeterHood' });
    const tri = new THREE.Shape();
    tri.moveTo(0, 0); tri.lineTo(0.44, 0); tri.lineTo(0.22, 0.4); tri.closePath();
    extrudeShape(ctx, flatMat(ctx, '#E8B93C', 0.6), tri, x0 + w / 2 - 0.22, y0 + h * 0.2, D + 0.8, 0.05, 'WarningTriangle');
    for (const cx of [x0 + w * 0.3, x0 + w * 0.7]) {
      cylinder(ctx, flatMat(ctx, '#E8EDF3', 0.6), cx, y0 + 0.04, D + 0.3, 0.09, 0.09, h * 0.14, 10, {
        cast: false,
        name: 'Conduit',
      });
    }
    return;
  }
  if (k === 'bicycle-stand') {
    // Front-plane wheel hoops + top rail, legs, tie bar, base channel (2D).
    const hoopMat = flatMat(ctx, customColor(el, '#3A3F47'), 0.4, 0.7);
    box(ctx, hoopMat, x0, y0 + h - 0.16, D + 0.95, w, 0.16, 0.16, { name: 'TopRail' });
    box(ctx, hoopMat, x0, y0 + h * 0.42, D + 0.95, w, 0.12, 0.12, { cast: false, name: 'TieBar' });
    box(ctx, metal, x0, y0, D + 0.8, w, 0.14, 0.42, { name: 'BaseChannel' });
    for (const lx of [x0 + 0.2, x0 + w - 0.2]) {
      box(ctx, hoopMat, lx - 0.08, y0, D + 0.9, 0.16, h, 0.16, { name: 'StandLeg' });
    }
    const hoops = Math.max(2, Math.round(w / 2.4));
    for (let i = 0; i < hoops; i++) {
      const hx = x0 + ((i + 0.5) * w) / hoops;
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(Math.min(0.85, h * 0.36), 0.07, 10, 24, Math.PI), hoopMat);
      hoop.position.set(hx, y0 + h * 0.42, D + 1.02);
      hoop.name = 'BikeHoop';
      addObj(ctx, hoop);
    }
    return;
  }
  if (k === 'outdoor-bench') {
    // Slatted timber bench on MS legs with armrests.
    const slat = texturedMat(ctx, 'wood', WOOD_COLOR, w, 0.4, 0.7);
    for (let sz = D + 0.35; sz < D + 1.75; sz += 0.42) {
      box(ctx, slat, x0, y0 + h * 0.48, sz, w, 0.16, 0.34, { name: 'BenchSeatSlat' });
    }
    for (let i = 0; i < 3; i++) {
      const back = box(ctx, slat, x0, y0 + h * (0.62 + i * 0.15), D + 0.22, w, h * 0.11, 0.13, {
        name: 'BenchBackSlat',
      });
      back.rotation.x = -0.16;
    }
    for (const lx of [x0 + 0.35, x0 + w - 0.35]) {
      box(ctx, metal, lx - 0.09, y0, D + 0.4, 0.18, h * 0.48, 1.35, { name: 'BenchLeg' });
      box(ctx, metal, lx - 0.09, y0 + h * 0.48, D + 0.28, 0.18, h * 0.52, 0.16, { name: 'BenchBackPost' });
      box(ctx, slat, lx - 0.14, y0 + h * 0.72, D + 0.35, 0.28, 0.13, 1.45, { name: 'Armrest' });
    }
    return;
  }
  if (k === 'dustbin-enclosure') {
    // Single louvered-door cabinet, flip lid + handle, feet (2D).
    const slatMat = texturedMat(ctx, 'vwood', customColor(el, '#8A6B4A'), w, h, 0.75);
    box(ctx, slatMat, x0, y0 + 0.3, D + 0.2, w, h - 0.75, 1.5, { name: 'BinCabinet' });
    louverPanel(ctx, x0 + 0.14, y0 + 0.44, D + 1.68, w - 0.28, h - 1.05, shadeHex(customColor(el, '#8A6B4A'), 0.85), 0.14);
    box(ctx, slatMat, x0 - 0.08, y0 + h - 0.45, D + 0.12, w + 0.16, 0.3, 1.66, { name: 'FlipLid' });
    box(ctx, metal, x0 + w / 2 - 0.45, y0 + h - 0.72, D + 1.82, 0.9, 0.1, 0.1, { cast: false, name: 'LidHandle' });
    for (const fx of [x0 + 0.25, x0 + w - 0.25]) {
      box(ctx, metal, fx - 0.09, y0, D + 1.45, 0.18, 0.3, 0.18, { name: 'CabinetFoot' });
    }
    return;
  }
  if (k === 'clothes-drying-stand') {
    // X-frame stand with parallel drying rods.
    for (const lx of [x0 + 0.25, x0 + w - 0.25]) {
      barBetween3D(ctx, metal, lx, y0, D + 0.35, lx, y0 + h, D + 1.55, 0.09, 'StandLeg');
      barBetween3D(ctx, metal, lx, y0, D + 1.55, lx, y0 + h, D + 0.35, 0.09, 'StandLeg');
    }
    for (let rz = D + 0.4; rz <= D + 1.55; rz += 0.29) {
      const rod = cylinder(ctx, flatMat(ctx, '#B9C2CC', 0.35, 0.8), x0 + w / 2, y0 + h - 0.06, rz, 0.04, 0.04, w - 0.4, 8, {
        cast: false,
        name: 'DryingRod',
      });
      rod.rotation.z = Math.PI / 2;
    }
    return;
  }
  // Fallback (registry guard warns if a future kind lands here).
  box(ctx, flatMat(ctx, color, 0.85), x0, y0, z0, w, h, elementDepthFt(el), {
    name: 'Extra',
  });
}

// ---------------------------------------------------------------------------
// Corner Villa pack (2026-12-13, Zeeshan reference): sloped canopy roof,
// corner-wrap balcony, stone pillar bands, hanging planters, landscape
// pack, corbels + dentil/cove cornices. Every kind gets dedicated exact
// geometry (no generic fallback). Corner elements wrap the LEFT building
// corner (the Corner camera sees front + left side). Landscape kinds sit
// in the front yard (z > depth) so the preset reads like the reference:
// planter bed -> striped lawn -> curb -> road.
// ---------------------------------------------------------------------------

function leafMats(ctx: BuildCtx): THREE.Material[] {
  return [
    flatMat(ctx, '#2F5D2E', 0.98),
    flatMat(ctx, '#3E7C3A', 0.98),
    flatMat(ctx, '#558F43', 0.98),
    flatMat(ctx, '#74AC58', 0.98),
  ];
}

/** One tropical plant: stems + large flattened rotated leaves. */
function tropicalPlantAt(
  ctx: BuildCtx,
  x: number,
  y: number,
  z: number,
  s: number,
  seed: number
): void {
  if (plantsOn(ctx)) {
    addPlant(ctx, buildTropicalPlant(s, seed), x, y, z);
    return;
  }
  const rnd = mulberry(seed);
  const leaves = leafMats(ctx);
  const stem = flatMat(ctx, '#4A6B35', 0.95);
  const n = 7;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + rnd() * 0.5;
    const tilt = 0.35 + rnd() * 0.55;
    const len = (2.1 + rnd() * 1.1) * s;
    const tipX = x + Math.cos(ang) * tilt * len * 0.55;
    const tipZ = z + Math.sin(ang) * tilt * len * 0.55;
    const tipY = y + len;
    barBetween3D(ctx, stem, x, y, z, tipX, tipY - len * 0.35, tipZ, 0.07 * s, 'TropicalStem');
    const leaf = sphere(ctx, leaves[i % leaves.length], tipX, tipY - len * 0.18, tipZ, 0.62 * s, 'TropicalLeaf');
    leaf.scale.set(0.58 * s, 1.95 * s, 0.18 * s);
    leaf.rotation.set(Math.sin(ang) * tilt, ang, -Math.cos(ang) * tilt);
  }
  const heart = sphere(ctx, leaves[1], x, y + 1.15 * s, z, 0.55 * s, 'TropicalHeart');
  heart.scale.set(0.8 * s, 1.25 * s, 0.8 * s);
}

/** Stone-clad pillar: white base/top, stacked-stone middle, capital. */
function stonePillarAt(
  ctx: BuildCtx,
  x: number,
  y: number,
  z: number,
  size: number,
  h: number,
  stoneColor: string
): void {
  const white = flatMat(ctx, '#FFFFFF', 0.85);
  const stone = texturedMat(ctx, 'stacked', stoneColor, size, h * 0.56, 0.92);
  const baseH = h * 0.18;
  const stoneH = h * 0.56;
  box(ctx, white, x - 0.09, y, z - 0.09, size + 0.18, 0.22, size + 0.18, { name: 'PillarBase' });
  box(ctx, white, x, y, z, size, baseH, size, { name: 'PillarWhiteBase' });
  box(ctx, stone, x - 0.05, y + baseH, z - 0.05, size + 0.1, stoneH, size + 0.1, { name: 'PillarStoneBand' });
  const joint = flatMat(ctx, '#E8E2D4', 0.9);
  for (let i = 1; i <= 3; i++) {
    box(ctx, joint, x - 0.07, y + baseH + (stoneH * i) / 4 - 0.035, z - 0.07, size + 0.14, 0.07, size + 0.14, {
      cast: false,
      name: 'PillarStoneJoint',
    });
  }
  box(ctx, white, x, y + baseH + stoneH, z, size, h - baseH - stoneH, size, { name: 'PillarWhiteTop' });
  box(ctx, white, x - 0.09, y + h - 0.22, z - 0.09, size + 0.18, 0.22, size + 0.18, { name: 'PillarCapital' });
}

/** Stepped corbel bracket projecting +z from the wall face at zWall. */
function corbelAt(
  ctx: BuildCtx,
  cx: number,
  yTop: number,
  zWall: number,
  w: number,
  h: number,
  proj: number,
  material: THREE.Material
): void {
  box(ctx, material, cx - w / 2, yTop - h * 0.16, zWall, w, h * 0.16, proj, { name: 'CorbelCap' });
  const steps = 3;
  for (let i = 0; i < steps; i++) {
    const sy = yTop - h * 0.16 - ((i + 1) * h * 0.62) / steps;
    const depth = proj * (1 - (i + 1) * 0.22);
    const sw = w * (1 - (i + 1) * 0.14);
    box(ctx, material, cx - sw / 2, sy, zWall, sw, (h * 0.62) / steps, depth, { name: 'CorbelStep' });
  }
  box(ctx, material, cx - w * 0.2, yTop - h, zWall, w * 0.4, h * 0.22, proj * 0.34, { name: 'CorbelFoot' });
}

function buildCornerVilla(ctx: BuildCtx, el: FacadeElement): void {
  const D = ctx.depth;
  const W = ctx.model.plotWidthInches * IN;
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const k = el.kind;
  const white = flatMat(ctx, '#FFFFFF', 0.85);
  const blackMetal = flatMat(ctx, '#14181F', 0.45, 0.65);
  const brownTrim = flatMat(ctx, '#6B4226', 0.65);

  const elSide = ctx.side ?? el.side ?? 'front';
  const onSide = elSide !== 'front';
  // Direction along local +x toward the FRONT corner: Left +1, Right -1.
  const frontDir = elSide === 'left' ? 1 : -1;
  const frontHasKind = (ctx.allElements ?? []).some(
    (o) => (o.side ?? 'front') === 'front' && o.kind === k
  );

  // Front corner composites return toward the chosen corner side. The
  // builders below author a LEFT return; mirror the whole element about
  // the front centre when the corner is on the Right.
  if (
    !onSide &&
    ctx.cornerSide === 'right' &&
    ['sloped-canopy-roof', 'corner-wrap-balcony', 'planter-bed', 'lawn-strip', 'road-curb'].includes(k)
  ) {
    const mirror = new THREE.Group();
    mirror.name = 'CornerReturnMirror';
    mirror.scale.x = -1;
    mirror.position.x = W;
    (ctx.currentGroup ?? ctx.group).add(mirror);
    const prev = ctx.currentGroup;
    ctx.currentGroup = mirror;
    try {
      buildCornerVilla(
        { ...ctx, cornerSide: 'left' },
        { ...el, xInches: W * 12 - el.xInches - el.widthInches }
      );
    } finally {
      ctx.currentGroup = prev;
    }
    return;
  }

  if (onSide) {
    // Side instances build ONLY their side portion, inside the element
    // box along the side wall — never the front return / full landscape
    // duplication the front builders author.
    if (k === 'sloped-canopy-roof') {
      const proj = el.projectionInches !== undefined ? Math.max(0.5, el.projectionInches / 12) : 6.5;
      const backZ = D - 2.2;
      const frontZ = D + proj;
      const backY = y0 + h;
      const frontY = y0 + Math.max(0.4, h * 0.12);
      const run = frontZ - backZ;
      const drop = backY - frontY;
      const ang = Math.atan2(drop, run);
      const slopeLen = Math.hypot(run, drop) + 0.5;
      const roofMat = texturedMat(ctx, 'plaster', customColor(el, '#F2EFE9'), w, slopeLen, 0.8);
      const slab = box(ctx, roofMat, 0, 0, 0, w + 0.6, 0.34, slopeLen, { name: 'SideCanopySlab' });
      slab.position.set(x0 + w / 2, (backY + frontY) / 2, (backZ + frontZ) / 2);
      slab.rotation.x = ang;
      const soffit = box(ctx, white, 0, 0, 0, w + 0.45, 0.1, slopeLen - 0.35, { name: 'SideCanopySoffit' });
      soffit.position.set(x0 + w / 2, (backY + frontY) / 2 - 0.24, (backZ + frontZ) / 2);
      soffit.rotation.x = ang;
      const fascia = box(ctx, brownTrim, 0, 0, 0, w + 0.64, 0.42, 0.22, { name: 'SideCanopyTrim' });
      fascia.position.set(x0 + w / 2, frontY - 0.05, frontZ + 0.12);
      fascia.rotation.x = ang;
      for (const ex of [x0 - 0.3, x0 + w + 0.3]) {
        barBetween3D(ctx, brownTrim, ex, backY + 0.12, backZ - 0.1, ex, frontY + 0.05, frontZ + 0.2, 0.24, 'SideCanopySideTrim');
      }
      box(ctx, brownTrim, x0 - 0.3, backY - 0.05, backZ - 0.35, w + 0.6, 0.3, 0.4, { name: 'SideCanopyRidgeTrim' });
      const rim = flatMat(ctx, '#1F2937', 0.6, 0.3);
      for (const lz of [D + 1.6, D + 4.4]) {
        const t = (lz - backZ) / run;
        const ly = backY - drop * t - 0.34;
        for (let lx = x0 + 2.4; lx < x0 + w - 1; lx += 5.2) {
          const disc = cylinder(ctx, rim, lx, ly - 0.05, lz, 0.17, 0.17, 0.09, 14, { cast: false, name: 'SideCanopyLightRim' });
          disc.rotation.x = ang;
          const glow = cylinder(ctx, glowMat(ctx), lx, ly - 0.11, lz, 0.11, 0.11, 0.05, 12, { cast: false, name: 'SideCanopyDownlight' });
          glow.rotation.x = ang;
        }
      }
      return;
    }
    if (k === 'corner-wrap-balcony') {
      const proj = el.projectionInches !== undefined ? Math.max(0.5, el.projectionInches / 12) : 4.5;
      const frontZ = D + proj;
      const bandH = Math.min(1.9, h * 0.17);
      const slabTop = y0 + bandH + 0.3;
      const railTop = slabTop + 3.15;
      const mustard = texturedMat(ctx, 'plaster', customColor(el, '#C9973F'), w, bandH, 0.85);
      const tileFloor = texturedMat(ctx, 'tile', '#D8D5CE', w, proj, 0.8);
      box(ctx, tileFloor, x0, y0 + bandH, D, w, 0.3, proj, { cast: false, name: 'SideWrapFloor' });
      box(ctx, mustard, x0 - 0.06, y0, frontZ - 0.62, w + 0.12, bandH, 0.68, { name: 'SideMustardBand' });
      box(ctx, white, x0 - 0.1, y0 - 0.28, frontZ - 0.72, w + 0.2, 0.28, 0.82, { name: 'SideBandSoffit' });
      // End band/rails at the front-corner end only.
      const endX = frontDir > 0 ? x0 + w - 0.62 : x0;
      box(ctx, mustard, endX, y0, D, 0.62, bandH, proj, { name: 'SideMustardEndBand' });
      const corbelMat = flatMat(ctx, '#EDE6D6', 0.85);
      for (let cx = x0 + 2; cx < x0 + w - 0.6; cx += 4) {
        corbelAt(ctx, cx, y0 - 0.28, frontZ - 1.55, 0.85, 1.25, 1.5, corbelMat);
      }
      const railZ = frontZ - 0.3;
      for (let i = 0; i < 5; i++) {
        const ry = slabTop + 0.45 + i * 0.58;
        box(ctx, blackMetal, x0, ry, railZ - 0.05, w, 0.09, 0.09, { cast: false, name: 'SideWrapRailBar' });
        box(ctx, blackMetal, frontDir > 0 ? x0 + w - 0.3 : x0 + 0.21, ry, D, 0.09, 0.09, proj - 0.3, { cast: false, name: 'SideWrapEndBar' });
      }
      box(ctx, blackMetal, x0, railTop, railZ - 0.09, w, 0.16, 0.17, { name: 'SideWrapHandrail' });
      box(ctx, blackMetal, frontDir > 0 ? x0 + w - 0.34 : x0 + 0.17, railTop, D, 0.17, 0.16, proj - 0.2, { name: 'SideWrapEndRail' });
      for (let px = x0 + 0.4; px < x0 + w; px += 4) {
        box(ctx, blackMetal, px - 0.06, slabTop, railZ - 0.06, 0.12, railTop - slabTop, 0.12, { cast: false, name: 'SideWrapRailPost' });
      }
      for (const t of [0.3, 0.58, 0.84]) {
        box(ctx, white, x0 + w * t - 0.55, slabTop, railZ - 0.32, 1.1, railTop - slabTop + 0.16, 0.62, { name: 'SideWrapWhitePier' });
      }
      const pillarH = Math.max(3.4, y0 + h - slabTop);
      stonePillarAt(ctx, x0 + 0.25, slabTop, frontZ - 1.15, 1.05, pillarH, '#6E5F4C');
      stonePillarAt(ctx, x0 + w - 1.3, slabTop, frontZ - 1.15, 1.05, pillarH, '#6E5F4C');
      const supportH = Math.max(2, y0 - 0.28 - 1.5);
      stonePillarAt(ctx, x0 + 0.25, 1.5, frontZ - 1.15, 1.05, supportH, '#6E5F4C');
      stonePillarAt(ctx, x0 + w - 1.3, 1.5, frontZ - 1.15, 1.05, supportH, '#6E5F4C');
      return;
    }
    if (k === 'planter-bed' || k === 'lawn-strip' || k === 'road-curb') {
      // Front landscape already builds the side return strip; a side
      // instance of the same kind is its 2D/BOQ record, not a duplicate.
      if (frontHasKind) return;
      if (k === 'planter-bed') {
        const bedZ = D + 4.8;
        const bedD = 2.3;
        const bedH = 1.15;
        const tile = texturedMat(ctx, 'tile', customColor(el, '#D8D5CE'), w, bedH, 0.75);
        const soil = flatMat(ctx, '#4A3826', 1);
        box(ctx, tile, x0, 0, bedZ, w, bedH, bedD, { name: 'SidePlanterBedWall' });
        box(ctx, soil, x0 + 0.15, bedH - 0.12, bedZ + 0.15, w - 0.3, 0.14, bedD - 0.3, { cast: false, name: 'SidePlanterSoil' });
        box(ctx, white, x0 - 0.1, bedH, bedZ - 0.1, w + 0.2, 0.14, bedD + 0.2, { cast: false, name: 'SidePlanterCoping' });
        let seed = 900;
        for (let px = x0 + 1.4; px < x0 + w - 0.6; px += 2.7) {
          tropicalPlantAt(ctx, px, bedH, bedZ + bedD / 2, 1.32, seed += 17);
          shrub(ctx, px + 1.4, bedH + 0.42, bedZ + bedD / 2, 0.52);
        }
      } else if (k === 'lawn-strip') {
        const greens = ['#7FA85C', '#5C8A42'];
        let i = 0;
        for (let sx = x0; sx < x0 + w; sx += 2.6, i++) {
          box(ctx, flatMat(ctx, greens[i % 2], 1), sx, 0.01, D + 7.35, Math.min(2.6, x0 + w - sx), 0.09, 6.05, { cast: false, name: 'SideLawnStripe' });
        }
      } else {
        const asphalt = texturedMat(ctx, 'concrete', customColor(el, '#383F49'), w, 6, 0.98);
        const curb = flatMat(ctx, '#D1D5DB', 0.9);
        box(ctx, curb, x0, 0, D + 13.4, w, 0.34, 0.85, { name: 'SideCurbStrip' });
        box(ctx, asphalt, x0, -0.04, D + 14.25, w, 0.1, 6.4, { cast: false, name: 'SideRoadStrip' });
        for (let dx = x0 + 1; dx < x0 + w - 2; dx += 4.4) {
          box(ctx, white, dx, 0.07, D + 17.2, 2.1, 0.04, 0.28, { cast: false, name: 'SideRoadDashStrip' });
        }
      }
      return;
    }
    if (k === 'stone-pillar-band') {
      const size = Math.max(0.9, w);
      stonePillarAt(ctx, x0, y0, D + 0.08, size, h, customColor(el, '#6E5F4C'));
      return;
    }
    // tropical-plant / landscape-tree / bollard-light / hanging-planter /
    // entrance-steps / corbels / cornices fall through to the local
    // builders below (offsets adjusted there via onSide).
  }

  if (k === 'sloped-canopy-roof') {
    // Big sloped canopy: high at the wall, sloping down over the balcony,
    // white soffit + recessed downlights, brown edge trim, left return.
    const proj = el.projectionInches !== undefined ? Math.max(0.5, el.projectionInches / 12) : 6.5;
    const backZ = D - 2.2;
    const frontZ = D + proj;
    const backY = y0 + h;
    const frontY = y0 + Math.max(0.4, h * 0.12);
    const run = frontZ - backZ;
    const drop = backY - frontY;
    const ang = Math.atan2(drop, run);
    const slopeLen = Math.hypot(run, drop) + 0.5;
    const roofMat = texturedMat(ctx, 'plaster', customColor(el, '#F2EFE9'), w, slopeLen, 0.8);
    const slab = box(ctx, roofMat, 0, 0, 0, w + 1.7, 0.34, slopeLen, { name: 'CanopySlab' });
    slab.position.set(x0 + w / 2, (backY + frontY) / 2, (backZ + frontZ) / 2);
    slab.rotation.x = ang;
    const soffit = box(ctx, white, 0, 0, 0, w + 1.5, 0.1, slopeLen - 0.35, { name: 'CanopySoffit' });
    soffit.position.set(x0 + w / 2, (backY + frontY) / 2 - 0.24, (backZ + frontZ) / 2);
    soffit.rotation.x = ang;
    // Brown fascia on the front low edge + sloped side trims + ridge trim.
    const fascia = box(ctx, brownTrim, 0, 0, 0, w + 1.74, 0.42, 0.22, { name: 'CanopyFrontTrim' });
    fascia.position.set(x0 + w / 2, frontY - 0.05, frontZ + 0.12);
    fascia.rotation.x = ang;
    for (const ex of [x0 - 0.85, x0 + w + 0.85]) {
      barBetween3D(ctx, brownTrim, ex, backY + 0.12, backZ - 0.1, ex, frontY + 0.05, frontZ + 0.2, 0.24, 'CanopySideTrim');
    }
    box(ctx, brownTrim, x0 - 0.85, backY - 0.05, backZ - 0.35, w + 1.7, 0.3, 0.4, { name: 'CanopyRidgeTrim' });
    // Recessed downlights in the soffit (dark rim + warm glow disc).
    const rim = flatMat(ctx, '#1F2937', 0.6, 0.3);
    for (const lz of [D + 1.6, D + 4.4]) {
      const t = (lz - backZ) / run;
      const ly = backY - drop * t - 0.34;
      for (let lx = x0 + 2.4; lx < x0 + w - 1; lx += 5.2) {
        const disc = cylinder(ctx, rim, lx, ly - 0.05, lz, 0.17, 0.17, 0.09, 14, { cast: false, name: 'CanopyLightRim' });
        disc.rotation.x = ang;
        const glow = cylinder(ctx, glowMat(ctx), lx, ly - 0.11, lz, 0.11, 0.11, 0.05, 12, { cast: false, name: 'CanopyDownlight' });
        glow.rotation.x = ang;
      }
    }
    // Left return canopy over the wrap-balcony side return.
    const retLen = 15.5;
    const ret = box(ctx, roofMat, 0, 0, 0, 5.8, 0.34, retLen, { name: 'CanopyReturnSlab' });
    ret.position.set(x0 - 1.85, (backY + frontY) / 2 + 0.1, frontZ - retLen / 2 + 0.6);
    ret.rotation.z = ang * 0.82;
    const retSoffit = box(ctx, white, 0, 0, 0, 5.6, 0.1, retLen - 0.4, { name: 'CanopyReturnSoffit' });
    retSoffit.position.set(x0 - 1.85, (backY + frontY) / 2 - 0.14, frontZ - retLen / 2 + 0.6);
    retSoffit.rotation.z = ang * 0.82;
    barBetween3D(
      ctx, brownTrim,
      x0 - 4.7, frontY - 0.1, frontZ - retLen + 0.7,
      x0 - 4.7, frontY - 0.1, frontZ + 0.55,
      0.24, 'CanopyReturnTrim'
    );
    for (let lz = frontZ - 3; lz > frontZ - retLen + 2; lz -= 4.6) {
      const glow = cylinder(ctx, glowMat(ctx), x0 - 3.6, frontY + 0.75, lz, 0.11, 0.11, 0.05, 12, {
        cast: false,
        name: 'CanopyReturnDownlight',
      });
      glow.rotation.z = ang * 0.82;
    }
    return;
  }

  if (k === 'corner-wrap-balcony') {
    // Corner wrap balcony: deep mustard fascia band, black horizontal
    // rails interrupted by white piers, stone corner pillars up to the
    // canopy, support pillars below, corbels under the band, left return.
    const proj = el.projectionInches !== undefined ? Math.max(0.5, el.projectionInches / 12) : 4.5;
    const frontZ = D + proj;
    const bandH = Math.min(1.9, h * 0.17);
    const slabTop = y0 + bandH + 0.3;
    const railTop = slabTop + 3.15;
    const mustard = texturedMat(ctx, 'plaster', customColor(el, '#C9973F'), w, bandH, 0.85);
    const tileFloor = texturedMat(ctx, 'tile', '#D8D5CE', w, proj, 0.8);
    const retBackZ = D - 9.5;
    // Front + left-return slabs and mustard bands.
    box(ctx, tileFloor, x0, y0 + bandH, D, w, 0.3, proj, { cast: false, name: 'WrapBalconyFloor' });
    box(ctx, mustard, x0 - 0.06, y0, frontZ - 0.62, w + 0.12, bandH, 0.68, { name: 'MustardBand' });
    box(ctx, white, x0 - 0.1, y0 - 0.28, frontZ - 0.72, w + 0.2, 0.28, 0.82, { name: 'BandWhiteSoffitStrip' });
    box(ctx, tileFloor, x0 - proj, y0 + bandH, retBackZ, proj, 0.3, frontZ - retBackZ, { cast: false, name: 'WrapReturnFloor' });
    box(ctx, mustard, x0 - proj - 0.06, y0, retBackZ, 0.68, bandH, frontZ - retBackZ, { name: 'MustardBandReturn' });
    box(ctx, white, x0 - proj - 0.1, y0 - 0.28, retBackZ, 0.82, 0.28, frontZ - retBackZ, { name: 'BandWhiteSoffitReturn' });
    box(ctx, mustard, x0 - proj, y0, retBackZ - 0.06, proj, bandH, 0.62, { name: 'MustardBandReturnEnd' });
    // Corbels under the mustard band (front + return).
    const corbelMat = flatMat(ctx, '#EDE6D6', 0.85);
    for (let cx = x0 + 2; cx < x0 + w - 0.6; cx += 4) {
      corbelAt(ctx, cx, y0 - 0.28, frontZ - 1.55, 0.85, 1.25, 1.5, corbelMat);
    }
    for (let cz = retBackZ + 2; cz < frontZ - 1.4; cz += 4) {
      const c = box(ctx, corbelMat, x0 - proj - 0.15, y0 - 1.05, cz - 0.42, 1.35, 0.78, 0.85, { name: 'ReturnCorbel' });
      c.rotation.z = 0.0;
      box(ctx, corbelMat, x0 - proj - 0.15, y0 - 0.55, cz - 0.42, 1.5, 0.28, 0.85, { name: 'ReturnCorbelCap' });
    }
    // Black horizontal rails: 5 bars + handrail, front and return.
    const railZ = frontZ - 0.3;
    for (let i = 0; i < 5; i++) {
      const ry = slabTop + 0.45 + i * 0.58;
      box(ctx, blackMetal, x0, ry, railZ - 0.05, w, 0.09, 0.09, { cast: false, name: 'WrapRailBar' });
      box(ctx, blackMetal, x0 - proj + 0.25, ry, retBackZ, 0.09, 0.09, frontZ - retBackZ - 0.3, {
        cast: false,
        name: 'WrapReturnRailBar',
      });
    }
    box(ctx, blackMetal, x0, railTop, railZ - 0.09, w, 0.16, 0.17, { name: 'WrapHandrail' });
    box(ctx, blackMetal, x0 - proj + 0.21, railTop, retBackZ, 0.17, 0.16, frontZ - retBackZ - 0.2, { name: 'WrapReturnHandrail' });
    box(ctx, blackMetal, x0 - proj + 0.21, railTop, retBackZ - 0.05, proj - 0.2, 0.16, 0.17, { name: 'WrapReturnEndRail' });
    for (let i = 0; i < 5; i++) {
      const ry = slabTop + 0.45 + i * 0.58;
      box(ctx, blackMetal, x0 - proj + 0.25, ry, retBackZ - 0.05, proj - 0.25, 0.09, 0.09, {
        cast: false,
        name: 'WrapReturnEndBar',
      });
    }
    // Rail posts.
    for (let px = x0 + 0.4; px < x0 + w; px += 4) {
      box(ctx, blackMetal, px - 0.06, slabTop, railZ - 0.06, 0.12, railTop - slabTop, 0.12, { cast: false, name: 'WrapRailPost' });
    }
    for (let pz = retBackZ + 0.4; pz < frontZ - 0.4; pz += 4) {
      box(ctx, blackMetal, x0 - proj + 0.24, slabTop, pz - 0.06, 0.12, railTop - slabTop, 0.12, {
        cast: false,
        name: 'WrapReturnRailPost',
      });
    }
    // White pier blocks interrupting the rails.
    for (const t of [0.3, 0.58, 0.84]) {
      box(ctx, white, x0 + w * t - 0.55, slabTop, railZ - 0.32, 1.1, railTop - slabTop + 0.16, 0.62, { name: 'WrapWhitePier' });
    }
    for (const t of [0.38, 0.72]) {
      const pz = retBackZ + (frontZ - retBackZ) * t;
      box(ctx, white, x0 - proj + 0.02, slabTop, pz - 0.55, 0.62, railTop - slabTop + 0.16, 1.1, { name: 'WrapReturnWhitePier' });
    }
    // Stone corner pillars from balcony floor up toward the canopy.
    const pillarH = Math.max(3.4, y0 + h - slabTop);
    stonePillarAt(ctx, x0 - proj + 0.25, slabTop, frontZ - 1.15, 1.05, pillarH, '#6E5F4C');
    stonePillarAt(ctx, x0 + w - 1.3, slabTop, frontZ - 1.15, 1.05, pillarH, '#6E5F4C');
    stonePillarAt(ctx, x0 - proj + 0.25, slabTop, retBackZ + 0.1, 1.05, pillarH, '#6E5F4C');
    // Side-wall dressing so the corner reads like the reference side
    // facade: flat-glass side windows + horizontal groove lines.
    const sideGlass = flatMat(ctx, '#2B3A47', 0.25);
    const sideFrame = flatMat(ctx, '#232B36', 0.6, 0.3);
    for (const wy of [slabTop + 2.2, Math.max(3.6, y0 - 6.4)]) {
      box(ctx, sideFrame, -0.14, wy, D - 7.6, 0.16, 5.2, 3.6, { name: 'SideWindowFrame' });
      box(ctx, sideGlass, -0.2, wy + 0.18, D - 7.42, 0.1, 4.84, 3.24, { cast: false, name: 'SideWindowGlass' });
      box(ctx, sideFrame, -0.22, wy + 0.18, D - 5.86, 0.08, 4.84, 0.14, { cast: false, name: 'SideWindowMullion' });
    }
    const groove = flatMat(ctx, '#9AA3AD', 0.9);
    for (const gy of [y0 - 3.2, y0 - 6.2, slabTop + 6.4, slabTop + 9.2]) {
      if (gy > 1.8) box(ctx, groove, -0.06, gy, retBackZ + 1, 0.08, 0.09, D - retBackZ - 1.4, { cast: false, name: 'SideGrooveLine' });
    }
    // Support pillars below the outer corners down to the plinth.
    const supportH = Math.max(2, y0 - 0.28 - 1.5);
    stonePillarAt(ctx, x0 - proj + 0.25, 1.5, frontZ - 1.15, 1.05, supportH, '#6E5F4C');
    stonePillarAt(ctx, x0 + w - 1.3, 1.5, frontZ - 1.15, 1.05, supportH, '#6E5F4C');
    stonePillarAt(ctx, x0 - proj + 0.25, 1.5, retBackZ + 0.1, 1.05, supportH, '#6E5F4C');
    return;
  }

  if (k === 'stone-pillar-band') {
    const size = Math.max(0.9, w);
    stonePillarAt(ctx, x0, y0, D + 0.08, size, h, customColor(el, '#6E5F4C'));
    if (x0 < 0.6) {
      // Corner return pillar on the left side wall.
      stonePillarAt(ctx, -size - 0.08, y0, D - size - 0.4, size, h, customColor(el, '#6E5F4C'));
    } else if (x0 + w > W - 0.6) {
      stonePillarAt(ctx, W + 0.08, y0, D - size - 0.4, size, h, customColor(el, '#6E5F4C'));
    }
    return;
  }

  if (k === 'hanging-planter') {
    // Trailing vines from a trough; hangs at the mustard-band face when
    // placed under a corner-wrap balcony, else on the wall face.
    const wrap = (ctx.elements ?? []).some(
      (o) =>
        (o.kind === 'corner-wrap-balcony' || o.kind === 'horizontal-band') &&
        el.xInches < o.xInches + o.widthInches &&
        el.xInches + el.widthInches > o.xInches &&
        Math.abs(el.yInches + el.heightInches - o.yInches) < 30
    );
    const z = wrap ? D + 4.15 : D + 0.35; // side wrap/band checked via ctx.elements (side list)
    box(ctx, flatMat(ctx, '#374151', 0.7, 0.3), x0, y0 + h - 0.42, z - 0.3, w, 0.42, 0.62, { name: 'HangingTrough' });
    if (plantsOn(ctx)) {
      // Stage 10: trailing bougainvillea (instanced leaves + bracts).
      addPlant(ctx, buildBougainvillea(w, h - 0.3, el.id.length * 131 + Math.round(x0 * 10), true),
        x0 + w / 2, y0 + h - 0.35, z + 0.15);
      return;
    }
    const leaves = leafMats(ctx);
    const stem = flatMat(ctx, '#3E7C3A', 0.95);
    const strands = Math.max(4, Math.round(w / 0.55));
    const rnd = mulberry(el.id.length * 131 + Math.round(x0 * 10));
    for (let i = 0; i < strands; i++) {
      const sx = x0 + (w * (i + 0.5)) / strands;
      const len = h * (0.55 + rnd() * 0.42);
      barBetween3D(ctx, stem, sx, y0 + h - 0.4, z + 0.1, sx + (rnd() - 0.5) * 0.3, y0 + h - 0.4 - len, z + 0.22, 0.05, 'VineStem');
      const blobs = 4;
      for (let j = 0; j < blobs; j++) {
        const t = (j + 0.6) / blobs;
        const leaf = sphere(
          ctx,
          leaves[(i + j) % leaves.length],
          sx + (j % 2 ? 0.14 : -0.14),
          y0 + h - 0.45 - len * t,
          z + 0.24,
          0.21,
          'VineLeaf'
        );
        leaf.scale.set(0.24, 0.34, 0.16);
      }
    }
    const crown = sphere(ctx, leaves[1], x0 + w / 2, y0 + h - 0.25, z, 0.5, 'HangingCrown');
    crown.scale.set(w * 0.52, 0.42, 0.5);
    return;
  }

  if (k === 'planter-bed') {
    // Low tiled planter bed in the front yard + left return bed, soil and
    // a row of tropical plants.
    const bedZ = D + 4.9;
    const bedD = 2.3;
    const bedH = 1.15;
    const tile = texturedMat(ctx, 'tile', customColor(el, '#D8D5CE'), w, bedH, 0.75);
    const soil = flatMat(ctx, '#4A3826', 1);
    box(ctx, tile, x0 - 0.4, 0, bedZ, w + 0.8, bedH, bedD, { name: 'PlanterBedWall' });
    box(ctx, soil, x0 - 0.25, bedH - 0.12, bedZ + 0.15, w + 0.5, 0.14, bedD - 0.3, { cast: false, name: 'PlanterSoil' });
    box(ctx, white, x0 - 0.5, bedH, bedZ - 0.1, w + 1, 0.14, bedD + 0.2, { cast: false, name: 'PlanterCoping' });
    const joint = flatMat(ctx, '#9AA3AD', 0.9);
    for (let jx = x0 + 1.4; jx < x0 + w; jx += 1.4) {
      box(ctx, joint, jx, 0.08, bedZ + bedD - 0.02, 0.05, bedH - 0.16, 0.05, { cast: false, name: 'PlanterTileJoint' });
    }
    let seed = 700;
    for (let px = x0 + 1.4; px < x0 + w - 0.6; px += 2.7) {
      tropicalPlantAt(ctx, px, bedH, bedZ + bedD / 2, 1.32, seed += 17);
      shrub(ctx, px + 1.4, bedH + 0.42, bedZ + bedD / 2, 0.52);
    }
    // Left return bed along the side wall.
    const retX = -7.1;
    const retBackZ = D - 8.5;
    box(ctx, tile, retX, 0, retBackZ, bedD, bedH, bedZ + bedD - retBackZ, { name: 'PlanterReturnWall' });
    box(ctx, soil, retX + 0.15, bedH - 0.12, retBackZ + 0.15, bedD - 0.3, 0.14, bedZ + bedD - retBackZ - 0.3, {
      cast: false,
      name: 'PlanterReturnSoil',
    });
    box(ctx, white, retX - 0.1, bedH, retBackZ - 0.1, bedD + 0.2, 0.14, bedZ + bedD - retBackZ + 0.2, {
      cast: false,
      name: 'PlanterReturnCoping',
    });
    for (let pz = retBackZ + 1.8; pz < bedZ; pz += 3.1) {
      tropicalPlantAt(ctx, retX + bedD / 2, bedH, pz, 1.25, seed += 23);
    }
    return;
  }

  if (k === 'tropical-plant') {
    box(ctx, flatMat(ctx, '#5C4633', 0.95), x0 + w * 0.28, y0, D + (onSide ? 5.55 : 5.55), w * 0.44, 0.35, 0.8, { name: 'TropicalSoilMound' });
    tropicalPlantAt(ctx, x0 + w / 2, y0 + 0.3, D + 5.95, Math.max(0.7, h / 3.4), 4242 + Math.round(x0 * 7));
    return;
  }

  if (k === 'lawn-strip') {
    // Striped lawn: front yard + left side yard, mowing stripes.
    const greens = ['#6FAE35', '#558B2F'];
    const lawnZ0 = D + 7.35;
    const lawnZ1 = D + 13.4;
    const stripeW = 2.6;
    let i = 0;
    for (let sx = -13.4; sx < W + 1; sx += stripeW, i++) {
      box(ctx, texturedMat(ctx, 'lawn', greens[i % 2], stripeW, lawnZ1 - lawnZ0, 1),
        sx, 0.01, lawnZ0, stripeW, 0.09, lawnZ1 - lawnZ0, { cast: false, name: 'LawnMowBand' });
    }
    i = 0;
    for (let sz = D - 10; sz < lawnZ0; sz += stripeW, i++) {
      box(ctx, texturedMat(ctx, 'lawn', greens[i % 2], 6.1, stripeW, 1), -13.4, 0.01, sz, 6.1, 0.09, stripeW, {
        cast: false,
        name: 'LawnSideMowBand',
      });
    }
    return;
  }

  if (k === 'road-curb') {
    // Concrete curb + asphalt road with dashes, front and left side.
    const asphalt = texturedMat(ctx, 'concrete', customColor(el, '#4B5563'), w, 6, 0.98);
    const curb = flatMat(ctx, '#D1D5DB', 0.9);
    box(ctx, curb, -13.4, 0, D + 13.4, W + 14.4, 0.34, 0.85, { name: 'Curb' });
    box(ctx, asphalt, -13.4, -0.04, D + 14.25, W + 14.4, 0.1, 6.4, { cast: false, name: 'Road' });
    for (let dx = -11; dx < W; dx += 4.4) {
      box(ctx, white, dx, 0.07, D + 17.2, 2.1, 0.04, 0.28, { cast: false, name: 'RoadDash' });
    }
    box(ctx, curb, -14.25, 0, D - 10, 0.85, 0.34, 23.4, { name: 'SideCurb' });
    box(ctx, asphalt, -20.65, -0.04, D - 10, 6.4, 0.1, 30.6, { cast: false, name: 'SideRoad' });
    for (let dz = D - 8; dz < D + 12; dz += 4.4) {
      box(ctx, white, -17.6, 0.07, dz, 0.28, 0.04, 2.1, { cast: false, name: 'SideRoadDash' });
    }
    return;
  }

  if (k === 'landscape-tree') {
    const cx = x0 + w / 2;
    const cz = D + (onSide ? 9.5 : 10.6);
    if (plantsOn(ctx)) {
      // Stage 10: landscape tree is a parametric neem (2D sprite matches).
      addPlant(ctx, buildNeemTree(h, w, 900 + Math.round(cx * 13)), cx, 0, cz);
      return;
    }
    const trunk = flatMat(ctx, '#6B4A2F', 0.95);
    const trunkH = h * 0.52;
    cylinder(ctx, trunk, cx, 0, cz, 0.2, 0.38, trunkH, 10, { name: 'TreeTrunk' });
    const leaves = leafMats(ctx);
    const rnd = mulberry(900 + Math.round(cx * 13));
    const core = sphere(ctx, leaves[0], cx, trunkH + h * 0.3, cz, w * 0.3, 'TreeCanopyCore');
    core.scale.set(1.18, 0.95, 1.1);
    for (let i = 0; i < 11; i++) {
      const ang = (i / 11) * Math.PI * 2 + rnd() * 0.7;
      const d = w * (0.16 + rnd() * 0.17);
      const bx = cx + Math.cos(ang) * d;
      const bz = cz + Math.sin(ang) * d * 0.85;
      const by = trunkH + h * (0.18 + rnd() * 0.3);
      if (i < 5) barBetween3D(ctx, trunk, cx, trunkH - 0.4, cz, bx, by - h * 0.06, bz, 0.15, 'TreeBranch');
      const blob = sphere(ctx, leaves[1 + (i % 3)], bx, by, bz, w * (0.13 + rnd() * 0.08), 'TreeCanopy');
      blob.scale.set(1.2, 0.82, 1.05);
      blob.rotation.y = ang;
    }
    const top = sphere(ctx, leaves[3], cx + w * 0.04, h * 0.92, cz, w * 0.19, 'TreeCanopyTop');
    top.scale.set(1.15, 0.85, 1.05);
    return;
  }

  if (k === 'bollard-light') {
    const cx = x0 + w / 2;
    const cz = D + (onSide ? 12.4 : 12.75);
    const body = flatMat(ctx, customColor(el, '#1F2937'), 0.5, 0.55);
    cylinder(ctx, flatMat(ctx, '#374151', 0.7), cx, 0, cz, 0.42, 0.48, 0.22, 16, { name: 'BollardBase' });
    cylinder(ctx, body, cx, 0.18, cz, 0.3, 0.34, h - 0.5, 16, { name: 'BollardBody' });
    for (const t of [0.38, 0.58, 0.78]) {
      cylinder(ctx, flatMat(ctx, '#9CA3AF', 0.4, 0.7), cx, h * t, cz, 0.335, 0.335, 0.09, 16, {
        cast: false,
        name: 'BollardBand',
      });
    }
    cylinder(ctx, glowMat(ctx), cx, h - 0.34, cz, 0.27, 0.3, 0.26, 16, { cast: false, name: 'BollardGlowTop' });
    cylinder(ctx, body, cx, h - 0.08, cz, 0.34, 0.34, 0.1, 16, { name: 'BollardCap' });
    return;
  }

  if (k === 'external-staircase') {
    const stepMat = texturedMat(ctx, 'tile', customColor(el, '#E8E6E0'), w, 1, 0.7);
    const n = Math.max(5, Math.min(16, Math.round(h / 0.58)));
    const tw = w / n, th = h / n;
    for (let i = 0; i < n; i++) {
      box(ctx, stepMat, x0 + i * tw, y0, D + 0.2, tw + 0.02, th * (i + 1), 3.2, { name: 'ExternalStairStep' });
      box(ctx, flatMat(ctx, '#9AA3AD', 0.85), x0 + i * tw, y0 + th * (i + 1) - 0.07, D + 3.32, tw, 0.07, 0.1, { cast: false, name: 'StairNosing' });
    }
    barBetween3D(ctx, blackMetal, x0, y0 + th + 2.7, D + 3.25, x0 + w, y0 + h + 2.7, D + 3.25, 0.12, 'StairHandrail');
    for (let i = 0; i <= n; i += 2) box(ctx, blackMetal, x0 + i * tw - 0.05, y0 + i * th, D + 3.2, 0.1, 2.7, 0.1, { cast: false, name: 'StairBaluster' });
    return;
  }

  if (k === 'entrance-steps') {
    // White entrance steps projecting from the plinth + black side rails.
    const stepMat = texturedMat(ctx, 'tile', customColor(el, '#F3F4F6'), w, 1, 0.7);
    const steps = 3;
    const rise = Math.max(0.42, h / steps);
    for (let i = 0; i < steps; i++) {
      const sh = rise * (i + 1);
      box(ctx, stepMat, x0, 0, D + (steps - 1 - i) * 1.05, w, sh, 1.05, { name: 'EntranceStep' });
      box(ctx, flatMat(ctx, '#9AA3AD', 0.85), x0, sh - 0.07, D + (steps - 1 - i) * 1.05 + 0.98, w, 0.07, 0.09, {
        cast: false,
        name: 'StepNosing',
      });
    }
    box(ctx, stepMat, x0, 0, D - 0.4, w, rise * steps, 0.45, { name: 'EntranceLanding' });
    for (const rx of [x0 + 0.18, x0 + w - 0.18]) {
      barBetween3D(ctx, blackMetal, rx, rise + 2.5, D + 3.1, rx, rise * steps + 2.6, D - 0.2, 0.11, 'StepHandrail');
      for (const [pz, py] of [[D + 3.0, rise], [D + 1.9, rise * 2], [D + 0.8, rise * 3]] as const) {
        box(ctx, blackMetal, rx - 0.05, py, pz - 0.05, 0.1, 2.55, 0.1, { cast: false, name: 'StepRailPost' });
      }
      for (let i = 0; i < 3; i++) {
        const ry = rise + 1.1 + i * 0.62;
        barBetween3D(ctx, blackMetal, rx, ry, D + 3.05, rx, ry + rise * 2, D - 0.15, 0.07, 'StepRailBar');
      }
    }
    return;
  }

  if (k === 'corbel') {
    const material = wallMat(ctx, customColor(el, '#EDE6D6'), undefined, w, h);
    corbelAt(ctx, x0 + w / 2, y0 + h, D + 0.04, w, h, 1.6, material);
    return;
  }

  if (k === 'corbel-row') {
    const material = wallMat(ctx, customColor(el, '#EDE6D6'), undefined, w, h);
    box(ctx, material, x0, y0 + h - 0.3, D + 0.04, w, 0.3, 1.62, { name: 'CorbelRowCap' });
    box(ctx, flatMat(ctx, '#B9AE97', 0.9), x0, y0 + h - 0.42, D + 1.6, w, 0.1, 0.08, {
      cast: false,
      name: 'CorbelRowShadowGroove',
    });
    const n = Math.max(2, Math.round(w / 3.6));
    for (let i = 0; i < n; i++) {
      const cx = x0 + (w * (i + 0.5)) / n;
      corbelAt(ctx, cx, y0 + h - 0.3, D + 0.04, Math.min(1.05, (w / n) * 0.42), h - 0.3, 1.5, material);
    }
    return;
  }

  if (k === 'dentil-cornice') {
    const material = wallMat(ctx, customColor(el, '#F4EFE4'), undefined, w, h);
    box(ctx, material, x0 - 0.06, y0 + h * 0.7, D + 0.04, w + 0.12, h * 0.3, 1.34, { name: 'DentilCorona' });
    box(ctx, white, x0, y0 + h * 0.58, D + 0.04, w, h * 0.12, 1.12, { name: 'DentilFillet' });
    const n = Math.max(4, Math.floor(w / 0.78));
    for (let i = 0; i < n; i++) {
      const dx = x0 + (w * i) / n;
      box(ctx, material, dx + (w / n) * 0.18, y0 + h * 0.24, D + 0.04, (w / n) * 0.64, h * 0.34, 1.02, {
        name: 'DentilTooth',
      });
    }
    box(ctx, material, x0, y0, D + 0.04, w, h * 0.24, 0.82, { name: 'DentilBedMould' });
    box(ctx, flatMat(ctx, '#A79B84', 0.9), x0 + 0.08, y0 + 0.05, D + 0.84, w - 0.16, 0.06, 0.05, {
      cast: false,
      name: 'DentilDripGroove',
    });
    return;
  }

  if (k === 'cove-cornice') {
    const material = wallMat(ctx, customColor(el, '#F4EFE4'), undefined, w, h);
    box(ctx, white, x0 - 0.06, y0 + h * 0.8, D + 0.04, w + 0.12, h * 0.2, 1.3, { name: 'CoveCapFillet' });
    // Concave cove approximated by stepped tiers (depth grows slowly at
    // the bottom, fast at the top — the cove curve).
    const tiers = 6;
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers;
      const depth = 0.42 + 0.82 * t * t;
      box(ctx, material, x0, y0 + h * 0.14 + (h * 0.66 * i) / tiers, D + 0.04, w, (h * 0.66) / tiers + 0.02, depth, {
        name: 'CoveTier',
      });
    }
    box(ctx, material, x0, y0, D + 0.04, w, h * 0.14, 0.55, { name: 'CoveBedMould' });
    box(ctx, flatMat(ctx, '#A79B84', 0.9), x0 + 0.08, y0 + 0.04, D + 0.57, w - 0.16, 0.06, 0.05, {
      cast: false,
      name: 'CoveDripGroove',
    });
    return;
  }
}

/**
 * Every new design element must ship with a faithful 3D builder matching
 * its 2D look — no generic fallbacks (Zeeshan, 2026-12-08).
 *
 * This registry is typed Record<ElementKind, ...>, so adding a new kind
 * to the library without registering a 3D builder here fails the
 * TypeScript build. Each category builder additionally handles its kinds
 * individually (geometry/texture per kind, audited 2026-12-08); a runtime
 * kind missing from the registry logs a console warning instead of
 * silently rendering a generic box.
 */
// Reel elements (2026-12-22): parametric 3D matching the 2D drawings.
// Slat/bar gaps are real see-through holes (no backing); glass plain flat.
function buildReelElement(ctx: BuildCtx, el: FacadeElement): void {
  const D = faceZFor(ctx, el);
  const x0 = el.xInches * IN, y0 = el.yInches * IN;
  const w = el.widthInches * IN, h = el.heightInches * IN;
  const wood = flatMat(ctx, customColor(el, '#A9713F'), 0.8);
  const dark = flatMat(ctx, el.kind === 'vertical-bar-compound-gate' || el.kind === 'terrace-glass-planter-railing' ? customColor(el, '#2E343B') : '#2E343B', 0.42, 0.55);
  const cream = flatMat(ctx, el.kind === 'frame-box-balcony' || el.kind === 'tpl-balcony-frame-box' ? customColor(el, '#F3EDE2') : '#F3EDE2', 0.85);
  const glass = glassMat(ctx);
  const railGlass = railingGlassMat(ctx);
  const green = flatMat(ctx, '#5E8C4A', 0.95);
  if (el.kind === 'wood-slat-slit-screen') {
    const n = Math.max(6, Math.round(el.widthInches / 5));
    const sw = w / n;
    for (let i = 0; i < n; i++) box(ctx, wood, x0 + i * sw + sw * 0.14, y0, D, sw * 0.72, h, 0.28, { name: 'WoodSlat' });
    for (const f of [0.3, 0.5, 0.7]) box(ctx, glass, x0 + w * f - w * 0.0225, y0 + h * 0.36, D + 0.05, w * 0.045, h * 0.42, 0.06, { cast: false, name: 'SlitGlass' });
  } else if (el.kind === 'charcoal-grid-panel') {
    box(ctx, flatMat(ctx, customColor(el, '#343A42'), 0.7), x0, y0, D, w, h, 0.22, { name: 'CharcoalPanel' });
    const cols = Math.max(2, Math.round(el.widthInches / 34)), rows = Math.max(2, Math.round(el.heightInches / 28));
    for (let i = 1; i < cols; i++) box(ctx, dark, x0 + (w * i) / cols - 0.025, y0, D + 0.22, 0.05, h, 0.03, { cast: false, name: 'PanelLineV' });
    for (let i = 1; i < rows; i++) box(ctx, dark, x0, y0 + (h * i) / rows - 0.025, D + 0.22, w, 0.05, 0.03, { cast: false, name: 'PanelLineH' });
  } else if (el.kind === 'entrance-wood-sconce-panel') {
    box(ctx, wood, x0, y0, D, w, h, 0.24, { name: 'EntranceWoodPanel' });
    const n = Math.max(4, Math.round(el.widthInches / 9));
    for (let i = 1; i < n; i++) box(ctx, flatMat(ctx, '#5C3D22', 0.85), x0 + (w * i) / n - 0.02, y0, D + 0.24, 0.04, h, 0.03, { cast: false, name: 'WoodGroove' });
    box(ctx, dark, x0 + w * 0.68, y0 + h * 0.56, D + 0.3, Math.max(0.18, w * 0.1), h * 0.14, 0.22, { name: 'Sconce' });
    box(ctx, flatMat(ctx, '#FFD9A0', 0.4), x0 + w * 0.68, y0 + h * 0.675, D + 0.52, Math.max(0.18, w * 0.1), h * 0.025, 0.03, { cast: false, name: 'SconceGlow' });
    box(ctx, flatMat(ctx, '#FFD9A0', 0.4), x0 + w * 0.68, y0 + h * 0.56, D + 0.52, Math.max(0.18, w * 0.1), h * 0.025, 0.03, { cast: false, name: 'SconceGlow' });
  } else if (el.kind === 'stone-gate-pillar-planter') {
    const stone = flatMat(ctx, customColor(el, '#C9B99B'), 0.9);
    box(ctx, cream, x0 - w * 0.08, y0 + h * 0.93, D, w * 1.16, h * 0.07, 1.2, { name: 'PillarCap' });
    box(ctx, stone, x0, y0 + h * 0.2, D, w, h * 0.73, 1.1, { name: 'StonePillar' });
    for (let i = 1; i < 6; i++) box(ctx, flatMat(ctx, '#A8946F', 0.9), x0, y0 + h * 0.2 + (h * 0.73 * i) / 6, D + 1.1, w, 0.04, 0.03, { cast: false, name: 'StoneCourse' });
    box(ctx, cream, x0 - w * 0.25, y0, D - 0.2, w * 1.5, h * 0.2, 1.5, { name: 'Planter' });
    sphere(ctx, green, x0 + w * 0.2, y0 + h * 0.24, D + 0.55, w * 0.24, 'PlanterShrub');
    sphere(ctx, green, x0 + w * 0.8, y0 + h * 0.24, D + 0.55, w * 0.24, 'PlanterShrub');
  } else if (el.kind === 'vertical-bar-compound-gate') {
    const n = Math.max(8, Math.round(el.widthInches / 5));
    const bw = w / n;
    box(ctx, dark, x0, y0 + h * 0.94, D, w, h * 0.06, 0.18, { name: 'GateRailTop' });
    box(ctx, dark, x0, y0, D, w, h * 0.06, 0.18, { name: 'GateRailBottom' });
    for (let i = 0; i < n; i++) box(ctx, dark, x0 + i * bw + bw * 0.32, y0, D, bw * 0.36, h, 0.14, { name: 'GateBar' });
    box(ctx, dark, x0 + w / 2 - 0.06, y0, D, 0.12, h, 0.2, { name: 'GateCentrePost' });
  } else if (el.kind === 'terrace-glass-planter-railing') {
    const planterH = h * 0.34;
    box(ctx, railGlass, x0, y0 + planterH, D, w, h - planterH, 0.07, { cast: false, name: 'TerraceGlass' });
    box(ctx, dark, x0, y0 + h - 0.12, D - 0.03, w, 0.12, 0.14, { name: 'Handrail' });
    box(ctx, dark, x0, y0, D - 0.25, w, planterH, 0.8, { name: 'Planter' });
    const panels = Math.max(2, Math.round(el.widthInches / 36));
    for (let i = 0; i < panels; i++) shrub(ctx, x0 + (w * (i + 0.5)) / panels, y0 + planterH + 0.22, D + 0.15, Math.min(0.62, w / panels / 3.4));
  } else {
    // frame-box-balcony / recessed-balcony-wood-soffit: real 3D depth,
    // real shadows — no fake shadow/halo sticker planes.
    const recessed = el.kind === 'recessed-balcony-wood-soffit';
    const depth = recessed ? Math.max(0.4, elementDepthFt(el) * 0.35) : elementDepthFt(el);
    const frameT = Math.max(0.3, Math.min(w, h) * 0.07);
    const frontZ = D + depth;
    box(ctx, cream, x0, y0 + h - frameT, D, w, frameT, depth + 0.25, { name: 'FrameTop' });
    box(ctx, cream, x0, y0, D, w, frameT, depth + 0.25, { name: 'FrameBottomSlab' });
    box(ctx, cream, x0, y0, D, frameT, h, depth + 0.25, { name: 'FrameLeft' });
    box(ctx, cream, x0 + w - frameT, y0, D, frameT, h, depth + 0.25, { name: 'FrameRight' });
    const soffitMat = texturedMat(ctx, 'wood', '#8A5A33', w, depth, 0.68);
    box(ctx, soffitMat, x0 + frameT, y0 + h - frameT - 0.09, D, w - frameT * 2, 0.09, depth + 0.25, { cast: false, name: 'WoodSoffitUnderside' });
    const ledMat = mat(ctx, 'soffit-glow', () => new THREE.MeshStandardMaterial({ color: '#FFE2B0', emissive: '#FFB35C', emissiveIntensity: 2.6, roughness: 0.35 }));
    for (const fx of [0.3, 0.7]) {
      cylinder(ctx, ledMat, x0 + w * fx, y0 + h - frameT - 0.13, D + depth * 0.55, 0.16, 0.16, 0.05, 12, { cast: false, name: 'SoffitDownlight' });
    }
    if (recessed) {
      const soffitH = h * 0.14;
      box(ctx, wood, x0 + frameT, y0 + h - frameT - soffitH, D + 0.1, w - frameT * 2, soffitH, 0.18, { name: 'WoodSoffit' });
      for (let i = 1; i < 8; i++) {
        box(ctx, flatMat(ctx, '#5C3D22', 0.85), x0 + frameT + ((w - frameT * 2) * i) / 8, y0 + h - frameT - soffitH, D + 0.28, 0.04, soffitH, 0.03, { cast: false, name: 'SoffitGroove' });
      }
    }
    const railTop = y0 + Math.min(h * 0.4, 3.5);
    box(ctx, railGlass, x0 + frameT, y0 + frameT, frontZ, w - frameT * 2, Math.max(0.5, railTop - y0 - frameT), 0.07, { cast: false, name: 'BalconyGlassRailing' });
    box(ctx, dark, x0 + frameT, railTop - 0.1, frontZ - 0.03, w - frameT * 2, 0.1, 0.14, { name: 'Handrail' });
  }
}

type ElementBuilder = (ctx: BuildCtx, el: FacadeElement) => void;
/** Stage 10 library plants: parametric species sized to the element box,
 *  planted in the front yard in front of the facade plane (like
 *  landscape-tree / tropical-plant), 2D sprite matches the silhouette. */
function buildPlantElement(ctx: BuildCtx, el: FacadeElement): void {
  const D = ctx.depth;
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const cx = x0 + w / 2;
  const seed = 500 + Math.round(cx * 17 + y0 * 7);
  if (el.kind === 'neem-tree') {
    addPlant(ctx, buildNeemTree(h, w, seed), cx, y0, D + 6.5);
  } else if (el.kind === 'palm-tree') {
    addPlant(ctx, buildPalmTree(h, w, seed), cx, y0, D + 6.5);
  } else if (el.kind === 'bougainvillea') {
    // Climbs the wall face: stems centred on the element box.
    addPlant(ctx, buildBougainvillea(w, h, seed, false), cx, y0 + h / 2, D + 0.55);
  } else {
    addPlant(ctx, buildShrubPlant(Math.min(w, h) * 0.5, seed), cx, y0 + h * 0.42, D + 2.2);
  }
}


// Ref-9 elements (2026-12-23): parametric 3D matching the 2D drawings.
// Screens are real see-through (bars/dots, no backing); car/figure are
// scale props in the front yard.
function buildRef9Element(ctx: BuildCtx, el: FacadeElement): void {
  const D = faceZFor(ctx, el);
  const x0 = el.xInches * IN, y0 = el.yInches * IN;
  const w = el.widthInches * IN, h = el.heightInches * IN;
  const cream = flatMat(ctx, customColor(el, '#F3EDE2'), 0.85);
  const wood = flatMat(ctx, '#A9713F', 0.8);
  const dark = flatMat(ctx, el.kind === 'perforated-metal-screen' || el.kind === 'geometric-laser-screen' ? customColor(el, '#2E343B') : '#2E343B', 0.42, 0.55);
  const glass = railingGlassMat(ctx);
  if (el.kind === 'cantilever-soffit-slab') {
    box(ctx, cream, x0, y0 + h * 0.45, D, w, h * 0.55, 3.2, { name: 'SoffitSlabFascia' });
    box(ctx, wood, x0, y0 + h * 0.36, D, w, h * 0.12, 3.2, { name: 'WoodSoffitUnderside' });
    const glow = mat(ctx, 'soffit-glow', () => new THREE.MeshStandardMaterial({ color: '#FFE2B0', emissive: '#FFB35C', emissiveIntensity: 3, roughness: 0.4 }));
    for (const fx of [0.22, 0.5, 0.78]) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 18), glow);
      disc.position.set(x0 + w * fx, y0 + h * 0.34, D + 1.7); disc.name = 'SoffitDownlight'; addObj(ctx, disc);
    }
  } else if (el.kind === 'side-return-wall') {
    box(ctx, cream, x0, y0, D - 3, w, h, 3.2, { name: 'SideReturnWall' });
    for (let i = 1; i < 6; i++) box(ctx, flatMat(ctx, '#B9B2A4', 0.9), x0 + w - 0.04, y0 + (h * i) / 6, D - 3, 0.06, 0.04, 3.2, { cast: false, name: 'ReturnGroove' });
  } else if (el.kind === 'perforated-metal-screen') {
    const cols = Math.max(6, Math.round(el.widthInches / 12)), rows = Math.max(8, Math.round(el.heightInches / 12));
    for (let i = 0; i <= cols; i++) box(ctx, dark, x0 + (w * i) / cols - 0.05, y0, D, 0.1, h, 0.12, { cast: false, name: 'PerfV' });
    for (let i = 0; i <= rows; i++) box(ctx, dark, x0, y0 + (h * i) / rows - 0.05, D, w, 0.1, 0.12, { cast: false, name: 'PerfH' });
    box(ctx, cream, x0 - 0.12, y0 + h - 0.24, D - 0.05, w + 0.24, 0.24, 0.3, { name: 'PerfFrameTop' });
    box(ctx, cream, x0 - 0.12, y0, D - 0.05, w + 0.24, 0.24, 0.3, { name: 'PerfFrameBottom' });
    box(ctx, cream, x0 - 0.12, y0, D - 0.05, 0.24, h, 0.3, { name: 'PerfFrameL' });
    box(ctx, cream, x0 + w - 0.12, y0, D - 0.05, 0.24, h, 0.3, { name: 'PerfFrameR' });
  } else if (el.kind === 'rounded-frame-balcony' || el.kind === 'arched-soffit-balcony') {
    const t = Math.max(0.35, Math.min(w, h) * 0.09);
    const depth = elementDepthFt(el);
    const kindShape = el.kind === 'arched-soffit-balcony' ? 'arch' : 'rounded';
    const outer = recessOutline(kindShape, x0, y0, w, h);
    const inner = recessOutline(kindShape, x0 + t, y0 + t, w - t * 2, h - t * 2);
    outer.holes.push(new THREE.Path(inner.getPoints(24)));
    extrudeShape(ctx, cream, outer, 0, 0, D, depth, 'CurvedBalconyFrame', 16);
    box(ctx, wood, x0 + t, y0 + h - t - h * 0.14, D + depth * 0.25, w - t * 2, h * 0.14, 0.16, { cast: false, name: 'WoodSoffitBand' });
    box(ctx, glass, x0 + t, y0 + t, D + depth - 0.1, w - t * 2, Math.min(h * 0.42, 3.5), 0.07, { cast: false, name: 'BalconyGlass' });
    box(ctx, wood, x0 + t, y0 + t, D + depth - 0.55, w - t * 2, h * 0.13, 0.55, { name: 'Planter' });
    const n = Math.max(3, Math.round(el.widthInches / 30));
    for (let i = 0; i < n; i++) shrub(ctx, x0 + t + ((w - t * 2) * (i + 0.5)) / n, y0 + t + h * 0.16, D + depth - 0.3, Math.min(0.6, w / n / 3.2));
  } else if (el.kind === 'timber-louver-shutters') {
    const panels = 4, pw = w / panels;
    for (let i = 0; i < panels; i++) {
      const z = D + (i % 2 ? 0.28 : 0.05);
      const slats = Math.max(6, Math.round(el.heightInches / 7));
      for (let s = 0; s < slats; s++) box(ctx, i % 2 ? flatMat(ctx, '#7C4F2A', 0.85) : wood, x0 + i * pw + 0.04, y0 + (h * s) / slats, z, pw - 0.08, (h / slats) * 0.62, 0.1, { name: 'ShutterSlat' });
      box(ctx, dark, x0 + i * pw - 0.04, y0, z, 0.08, h, 0.14, { name: 'ShutterPost' });
    }
  } else if (el.kind === 'geometric-laser-screen') {
    const n = Math.max(4, Math.round(el.widthInches / 18));
    for (let i = 0; i <= n; i++) {
      box(ctx, dark, x0 + (w * i) / n - 0.05, y0, D, 0.1, h, 0.12, { cast: false, name: 'GeoV' });
      box(ctx, dark, x0, y0 + (h * i) / n - 0.05, D, w, 0.1, 0.12, { cast: false, name: 'GeoH' });
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const cx = x0 + (w * (i + 0.5)) / n, cy = y0 + (h * (j + 0.5)) / n;
      for (const rot of [Math.PI / 4, -Math.PI / 4]) {
        const d = new THREE.Mesh(unitBox, dark);
        d.scale.set((w / n) * 0.72, 0.09, 0.1);
        d.position.set(cx, cy, D + 0.06); d.rotation.z = rot; d.name = 'GeoDiag'; addObj(ctx, d);
      }
    }
  } else if (el.kind === 'car-silhouette') {
    const bodyM = flatMat(ctx, '#EDEDEA', 0.35, 0.25);
    box(ctx, bodyM, x0 + w * 0.05, y0 + h * 0.10, D + 1.2, w * 0.9, h * 0.42, 4.2, { name: 'CarBody' });
    box(ctx, flatMat(ctx, '#8FA6B0', 0.2, 0.3), x0 + w * 0.22, y0 + h * 0.52, D + 1.7, w * 0.56, h * 0.34, 3.2, { name: 'CarCabinGlass' });
    box(ctx, bodyM, x0 + w * 0.20, y0 + h * 0.86, D + 1.6, w * 0.6, h * 0.07, 3.4, { name: 'CarRoof' });
    for (const fx of [0.17, 0.83]) for (const fz of [1.5, 4.9]) {
      cylinder(ctx, dark, x0 + w * fx, y0 + h * 0.13, D + fz, h * 0.13, h * 0.13, 0.5, 14, { rotZ: Math.PI / 2, name: 'CarWheel' });
    }
    box(ctx, flatMat(ctx, '#D8DEE2', 0.3), x0 + w * 0.09, y0 + h * 0.38, D + 5.42, w * 0.16, h * 0.08, 0.06, { cast: false, name: 'HeadlightL' });
    box(ctx, flatMat(ctx, '#D8DEE2', 0.3), x0 + w * 0.75, y0 + h * 0.38, D + 5.42, w * 0.16, h * 0.08, 0.06, { cast: false, name: 'HeadlightR' });
  } else if (el.kind === 'scale-figure') {
    const fig = flatMat(ctx, '#4A4A48', 0.9);
    const cx = x0 + w / 2;
    sphere(ctx, fig, cx, y0 + h * 0.93, D + 2.2, Math.min(w * 0.3, h * 0.07), 'FigureHead');
    box(ctx, fig, cx - w * 0.17, y0 + h * 0.48, D + 2.05, w * 0.34, h * 0.38, 0.3, { name: 'FigureTorso' });
    box(ctx, fig, cx - w * 0.16, y0, D + 2.05, w * 0.13, h * 0.5, 0.3, { name: 'FigureLegL' });
    box(ctx, fig, cx + w * 0.03, y0, D + 2.05, w * 0.13, h * 0.5, 0.3, { name: 'FigureLegR' });
    box(ctx, fig, cx - w * 0.32, y0 + h * 0.5, D + 2.05, w * 0.11, h * 0.34, 0.26, { name: 'FigureArmL' });
    box(ctx, fig, cx + w * 0.21, y0 + h * 0.5, D + 2.05, w * 0.11, h * 0.34, 0.26, { name: 'FigureArmR' });
  }
}

// 3D Look / Depth (v17.17): parametric 3D matching 2D, see-through screens.
function buildDepth30Element(ctx: BuildCtx, el: FacadeElement): void {
  const D = faceZFor(ctx, el);
  const x0 = el.xInches * IN, y0 = el.yInches * IN;
  const w = el.widthInches * IN, h = el.heightInches * IN, cx = x0 + w / 2;
  const dScale = Math.max(0.25, elementDepthFt(el) / Math.max(0.25, schemaElementDepthFt(el)));
  const sd = (baseFt: number) => Math.max(0.15, baseFt * dScale);
  const cream = flatMat(ctx, customColor(el, '#F3EDE2'), 0.85);
  const wood = texturedMat(ctx, 'wood', customColor(el, '#A9713F'), Math.max(2, w), Math.max(2, h), 0.78), woodD = texturedMat(ctx, 'vwood', '#7C4F2A', Math.max(2, w), Math.max(2, h), 0.82);
  const dark = flatMat(ctx, '#2E343B', 0.42, 0.55), stone = texturedMat(ctx, 'stone', customColor(el, '#C9B99B'), Math.max(2, w), Math.max(2, h), 0.88);
  const terra = texturedMat(ctx, 'terracotta', customColor(el, '#B55D45'), Math.max(2, w), Math.max(2, h), 0.84), brick = texturedMat(ctx, 'brick', customColor(el, '#A8543C'), Math.max(2, w), Math.max(2, h), 0.88);
  const green = flatMat(ctx, '#4C733E', 0.92), glass = glassMat(ctx), rail = railingGlassMat(ctx);
  const back = flatMat(ctx, '#3A342C', 0.94);
  const frame = (depth: number, t = Math.max(0.28, Math.min(w, h) * 0.09)) => {
    const fd = sd(depth);
    box(ctx, cream, x0, y0 + h - t, D, w, t, fd, { name: 'DepthFrameTop' });
    box(ctx, cream, x0, y0, D, w, t, fd, { name: 'DepthFrameBottom' });
    box(ctx, cream, x0, y0, D, t, h, fd, { name: 'DepthFrameL' });
    box(ctx, cream, x0 + w - t, y0, D, t, h, fd, { name: 'DepthFrameR' });
    box(ctx, wood, x0 + t, y0 + h - t - h * 0.1, D, w - t * 2, h * 0.1, fd, { cast: false, name: 'DepthSoffit' });
  };
  const columns = (n: number, top: number, bot: number, z: number) => {
    for (let i = 0; i < n; i++) box(ctx, cream, x0 + (w * (i + 0.5)) / n - 0.16, bot, z, 0.32, top - bot, 0.32, { name: 'DepthColumn' });
  };
  const grid = (mat: THREE.Material, z: number, cols: number, rows: number, bar = 0.1) => {
    for (let i = 0; i <= cols; i++) box(ctx, mat, x0 + (w * i) / cols - bar / 2, y0, z, bar, h, bar, { cast: false, name: 'DepthGridV' });
    for (let i = 0; i <= rows; i++) box(ctx, mat, x0, y0 + (h * i) / rows - bar / 2, z, w, bar, bar, { cast: false, name: 'DepthGridH' });
  };
  const shrubs = (n: number, yy: number, z: number) => { for (let i = 0; i < n; i++) shrub(ctx, x0 + (w * (i + 0.5)) / n, yy, z, Math.min(0.55, w / n / 3)); };
  switch (el.kind) {
    case 'jharokha-balcony': frame(3); box(ctx, glass, x0 + w * 0.18, y0 + h * 0.3, D + 0.4, w * 0.64, h * 0.4, 0.08, { cast: false, name: 'JharokhaGlass' });
      box(ctx, terra, x0 - w * 0.04, y0 + h * 0.88, D, w * 1.08, h * 0.12, 3.4, { name: 'JharokhaChhatri' });
      for (const f of [0.25, 0.5, 0.75]) box(ctx, stone, x0 + w * f - 0.18, y0 - h * 0.02, D + 1.2, 0.36, h * 0.22, 1.6, { name: 'JharokhaCorbel' }); break;
    case 'deep-verandah-colonnade': box(ctx, back, x0 + w * 0.06, y0, D, w * 0.88, h * 0.84, 0.2, { name: 'VerandahBack' });
      box(ctx, glass, cx - w * 0.12, y0, D + 0.25, w * 0.24, h * 0.62, 0.08, { cast: false, name: 'VerandahDoor' });
      box(ctx, wood, x0, y0 + h * 0.84, D, w, h * 0.16, 5, { name: 'VerandahSoffitRoof' }); columns(4, y0 + h * 0.84, y0, D + 4.6);
      box(ctx, stone, x0, y0, D, w, 0.25, 5.2, { name: 'VerandahFloor' }); break;
    case 'eggcrate-brise-soleil': box(ctx, glass, x0 + w * 0.05, y0 + h * 0.05, D, w * 0.9, h * 0.9, 0.08, { cast: false, name: 'EggcrateGlass' });
      { const cN = Math.max(3, Math.round(el.widthInches / 24)), rN = Math.max(3, Math.round(el.heightInches / 24));
        for (let i = 0; i <= cN; i++) box(ctx, cream, x0 + (w * i) / cN - 0.09, y0, D + 0.15, 0.18, h, 1.4, { name: 'EggcrateV' });
        for (let i = 0; i <= rN; i++) box(ctx, cream, x0, y0 + (h * i) / rN - 0.09, D + 0.15, w, 0.18, 1.4, { name: 'EggcrateH' }); } break;
    case 'angled-fin-array': box(ctx, glass, x0 + w * 0.05, y0 + h * 0.05, D, w * 0.9, h * 0.9, 0.08, { cast: false, name: 'FinGlass' });
      { const n = Math.max(5, Math.round(el.widthInches / 15));
        for (let i = 0; i < n; i++) { const fin = new THREE.Mesh(unitBox, wood); fin.scale.set(0.12, h, sd(1.15));
          fin.position.set(x0 + (w * (i + 0.5)) / n, y0 + h / 2, D + 0.75); fin.rotation.y = Math.PI / 4; fin.name = 'AngledFin'; addObj(ctx, fin); } } break;
    case 'void-cube-frame': frame(3); shrubs(3, y0 + h * 0.18, D + 1.6);
      sphere(ctx, flatMat(ctx, '#FFE2B0', 0.4), cx, y0 + h * 0.62, D + 1.5, Math.min(w, h) * 0.09, 'VoidLight'); break;
    case 'offset-stacked-box': box(ctx, stone, x0, y0, D, w * 0.78, h * 0.5, 3.2, { name: 'OffsetLower' });
      box(ctx, glass, x0 + w * 0.1, y0 + h * 0.12, D + 3.22, w * 0.5, h * 0.28, 0.06, { cast: false, name: 'OffsetGlassLow' });
      box(ctx, cream, x0 + w * 0.22, y0 + h * 0.52, D, w * 0.78, h * 0.48, 3.5, { name: 'OffsetUpper' });
      box(ctx, glass, x0 + w * 0.34, y0 + h * 0.64, D + 3.52, w * 0.42, h * 0.26, 0.06, { cast: false, name: 'OffsetGlassUp' }); break;
    case 'glass-penthouse-box': box(ctx, stone, x0, y0, D, w, 0.3, 5.4, { name: 'PenthouseTerrace' });
      box(ctx, glass, x0 + w * 0.16, y0 + h * 0.18, D + 1.2, w * 0.68, h * 0.64, 3.6, { cast: false, name: 'PenthouseGlass' });
      box(ctx, cream, x0 + w * 0.1, y0 + h * 0.86, D + 0.9, w * 0.8, h * 0.14, 4.2, { name: 'PenthouseRoof' });
      box(ctx, rail, x0, y0 + 0.3, D + 5.1, w, h * 0.28, 0.07, { cast: false, name: 'PenthouseRail' }); shrubs(5, y0 + 0.55, D + 4.6); break;
    case 'chhatri-pavilion': box(ctx, back, x0 + w * 0.18, y0, D, w * 0.64, h * 0.58, 0.2, { name: 'ChhatriBack' });
      columns(3, y0 + h * 0.58, y0, D + 3.4);
      { const dome = new THREE.Mesh(new THREE.SphereGeometry(w * 0.46, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), terra);
        dome.position.set(cx, y0 + h * 0.58, D + 1.9); dome.scale.y = (h * 0.42) / (w * 0.46); dome.name = 'ChhatriDome'; addObj(ctx, dome); }
      sphere(ctx, woodD, cx, y0 + h * 1.0, D + 1.9, 0.14, 'ChhatriFinial'); break;
    case 'barrel-vault-roof': { const vault = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, 4, 28, 1, false, 0, Math.PI), cream);
        vault.rotation.z = Math.PI / 2; vault.rotation.y = Math.PI / 2; vault.position.set(cx, y0 + h * 0.18, D + 2);
        vault.scale.y = 1; vault.name = 'BarrelVault'; addObj(ctx, vault); }
      box(ctx, wood, x0, y0, D, w, h * 0.18, 4.2, { name: 'VaultEave' }); break;
    case 'dormer-window': box(ctx, cream, x0 + w * 0.18, y0, D, w * 0.64, h * 0.72, 2.5, { name: 'DormerBox' });
      box(ctx, glass, x0 + w * 0.3, y0 + h * 0.14, D + 2.52, w * 0.4, h * 0.46, 0.06, { cast: false, name: 'DormerGlass' });
      box(ctx, terra, x0 + w * 0.08, y0 + h * 0.72, D - 0.2, w * 0.84, h * 0.16, 2.9, { name: 'DormerRoof' }); break;
    case 'octagonal-turret': { const tur = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.44, w * 0.44, h * 0.72, 8), cream);
        tur.position.set(cx, y0 + h * 0.36, D + 1.8); tur.name = 'OctTurret'; addObj(ctx, tur);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(w * 0.52, h * 0.28, 8), terra);
        cone.position.set(cx, y0 + h * 0.86, D + 1.8); cone.name = 'TurretCone'; addObj(ctx, cone); }
      box(ctx, glass, cx - w * 0.08, y0 + h * 0.38, D + 2.2, w * 0.16, h * 0.3, 0.06, { cast: false, name: 'TurretGlass' }); break;
    case 'double-skin-brick-screen': box(ctx, glass, x0 + w * 0.06, y0 + h * 0.05, D, w * 0.88, h * 0.9, 0.08, { cast: false, name: 'BrickSkinGlass' });
      { const cN = Math.max(4, Math.round(el.widthInches / 18)), rN = Math.max(5, Math.round(el.heightInches / 18));
        for (let r = 0; r < rN; r++) for (let c = 0; c < cN; c++) if ((r + c) % 2 === 0)
          box(ctx, brick, x0 + (w * c) / cN + 0.04, y0 + (h * r) / rN + 0.04, D + 1.0, w / cN - 0.08, h / rN - 0.08, 0.35, { name: 'BrickSkinBlock' }); } break;
    case 'mashrabiya-screen-box': frame(2); grid(wood, D + 1.9, 5, 6, 0.14); break;
    case 'pooja-niche': box(ctx, back, x0 + w * 0.14, y0, D, w * 0.72, h * 0.92, 0.5, { name: 'PoojaRecess' });
      box(ctx, cream, x0 + w * 0.06, y0 + h * 0.82, D, w * 0.88, h * 0.18, 1.0, { name: 'PoojaArchTop' });
      box(ctx, stone, x0 + w * 0.18, y0 + h * 0.2, D + 0.4, w * 0.64, 0.14, 0.8, { name: 'PoojaShelf' });
      sphere(ctx, flatMat(ctx, '#FFD9A0', 0.35), cx, y0 + h * 0.38, D + 0.85, Math.max(0.12, w * 0.08), 'DiyaGlow'); break;
    case 'tulsi-vrindavan': box(ctx, terra, x0 + w * 0.22, y0, D + 0.6, w * 0.56, h * 0.62, 1.4, { name: 'TulsiPedestal' });
      box(ctx, back, cx - w * 0.1, y0 + h * 0.18, D + 2.02, w * 0.2, h * 0.26, 0.05, { cast: false, name: 'TulsiNiche' });
      shrub(ctx, cx, y0 + h * 0.78, D + 1.3, Math.min(0.55, w * 0.34)); break;
    case 'otta-sitout-platform': box(ctx, back, x0 + w * 0.1, y0 + h * 0.25, D, w * 0.8, h * 0.55, 0.2, { name: 'OttaBack' });
      box(ctx, terra, x0, y0 + h * 0.8, D, w, h * 0.2, 4.2, { name: 'OttaRoof' }); columns(3, y0 + h * 0.8, y0 + h * 0.25, D + 3.8);
      box(ctx, stone, x0, y0, D, w, h * 0.25, 4.4, { name: 'OttaPlatform' }); break;
    case 'torana-gateway-arch': box(ctx, cream, x0 + w * 0.06, y0, D + 1.2, w * 0.16, h * 0.72, 1.2, { name: 'ToranaL' });
      box(ctx, cream, x0 + w * 0.78, y0, D + 1.2, w * 0.16, h * 0.72, 1.2, { name: 'ToranaR' });
      box(ctx, cream, x0, y0 + h * 0.72, D + 1.2, w, h * 0.2, 1.2, { name: 'ToranaArchBand' });
      shrubs(3, y0 + 0.35, D + 3.2); break;
    case 'paving-apron': box(ctx, stone, x0, y0, D + 0.2, w, Math.max(0.12, h * 0.25), 6, { name: 'PavingApron' });
      for (let i = 1; i < 5; i++) box(ctx, dark, x0 + (w * i) / 5 - 0.03, y0 + Math.max(0.12, h * 0.25), D + 0.2, 0.06, 0.03, 6, { cast: false, name: 'PavingJoint' }); break;
    case 'rangoli-threshold': { const disc = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.42, w * 0.42, 0.05, 28), flatMat(ctx, '#FFF8EC', 0.9));
        disc.position.set(cx, y0 + 0.05, D + 1.8); disc.scale.z = 0.75; disc.name = 'Rangoli'; addObj(ctx, disc);
        const inner = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.18, w * 0.18, 0.06, 20), flatMat(ctx, '#F2C14E', 0.9));
        inner.position.set(cx, y0 + 0.06, D + 1.8); inner.scale.z = 0.75; inner.name = 'RangoliCentre'; addObj(ctx, inner); }
      box(ctx, stone, x0 + w * 0.1, y0 + h * 0.5, D + 0.2, w * 0.8, h * 0.4, 0.8, { name: 'ThresholdStep' }); break;
    case 'overhanging-branch-frame': { const br = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, w * 0.95, 8), woodD);
        br.rotation.z = Math.PI / 2.25; br.position.set(cx, y0 + h * 0.72, D + 4.5); br.name = 'Branch'; addObj(ctx, br); }
      shrubs(5, y0 + h * 0.78, D + 4.5); shrubs(3, y0 + h * 0.45, D + 4.8); break;
    case 'neighbour-silhouettes': box(ctx, flatMat(ctx, '#D8D3C8', 0.95), x0, y0, D - 0.6, w * 0.3, h * 0.75, 1.2, { name: 'NeighbourL' });
      box(ctx, flatMat(ctx, '#CFC8BC', 0.95), x0 + w * 0.7, y0, D - 0.6, w * 0.3, h * 0.85, 1.2, { name: 'NeighbourR' });
      box(ctx, cream, x0 + w * 0.34, y0, D, w * 0.32, h * 0.92, 2.2, { name: 'NeighbourMain' });
      box(ctx, glass, x0 + w * 0.42, y0 + h * 0.3, D + 2.22, w * 0.16, h * 0.35, 0.06, { cast: false, name: 'NeighbourGlass' }); break;
    case 'dappled-tree-shadow': { const m = new THREE.MeshBasicMaterial({ color: '#2E4030', transparent: true, opacity: 0.2, depthWrite: false });
        for (let i = 0; i < 12; i++) { const e = new THREE.Mesh(new THREE.CircleGeometry(w * (0.05 + (i % 3) * 0.02), 14), m);
          e.position.set(x0 + (w * ((i * 37) % 90 + 5)) / 100, y0 + (h * ((i * 53) % 85 + 8)) / 100, D + 0.12);
          e.scale.y = 0.7; e.name = 'DappleShadow'; addObj(ctx, e); } } break;
    case 'scooter-silhouette': box(ctx, terra, x0 + w * 0.14, y0 + h * 0.28, D + 2.2, w * 0.66, h * 0.34, 1.1, { name: 'ScooterBody' });
      box(ctx, dark, x0 + w * 0.34, y0 + h * 0.62, D + 2.25, w * 0.34, h * 0.13, 1.0, { name: 'ScooterSeat' });
      for (const f of [0.2, 0.82]) cylinder(ctx, dark, x0 + w * f, y0 + h * 0.18 - 0.14, D + 2.75, h * 0.18, h * 0.18, 0.28, 14, { rotX: Math.PI / 2, name: 'ScooterWheel' });
      box(ctx, dark, x0 + w * 0.8, y0 + h * 0.5, D + 2.6, 0.1, h * 0.42, 0.1, { name: 'ScooterStem' }); break;
    case 'open-casement-shutter': box(ctx, back, x0 + w * 0.3, y0 + h * 0.06, D, w * 0.62, h * 0.88, 0.3, { name: 'CasementOpening' });
      box(ctx, glass, x0 + w * 0.58, y0 + h * 0.14, D + 0.35, w * 0.28, h * 0.72, 0.06, { cast: false, name: 'CasementFixed' });
      { const leaf = new THREE.Mesh(new THREE.BoxGeometry(w * 0.3, h * 0.84, 0.1), wood);
        leaf.position.set(x0 + w * 0.16, y0 + h * 0.5, D + 1.1); leaf.rotation.y = -Math.PI / 3.2; leaf.name = 'CasementLeafOpen'; addObj(ctx, leaf); } break;
    case 'safety-grill-box': box(ctx, glass, x0 + w * 0.14, y0 + h * 0.12, D + 0.2, w * 0.72, h * 0.76, 0.07, { cast: false, name: 'GrillGlass' });
      frame(1.5, Math.max(0.16, Math.min(w, h) * 0.06)); grid(dark, D + 1.45, 5, 3, 0.07); break;
    case 'retractable-fabric-awning': { const aw = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 3), terra);
        aw.position.set(cx, y0 + h * 0.62, D + 1.6); aw.rotation.x = 0.5; aw.name = 'FabricAwning'; addObj(ctx, aw); }
      box(ctx, woodD, x0, y0 + h * 0.42, D + 2.9, w, h * 0.18, 0.14, { name: 'AwningValance' });
      box(ctx, dark, x0 + w * 0.06, y0, D + 2.7, 0.08, h * 0.55, 0.08, { name: 'AwningArmL' });
      box(ctx, dark, x0 + w * 0.9, y0, D + 2.7, 0.08, h * 0.55, 0.08, { name: 'AwningArmR' }); break;
    case 'shopfront-signboard': box(ctx, dark, x0, y0 + h * 0.76, D + 1.2, w, h * 0.24, 0.7, { name: 'Signboard' });
      box(ctx, flatMat(ctx, '#FFE2B0', 0.4), x0 + w * 0.3, y0 + h * 0.84, D + 1.92, w * 0.4, h * 0.08, 0.04, { cast: false, name: 'SignGlow' });
      box(ctx, glass, x0 + w * 0.06, y0 + h * 0.06, D + 0.3, w * 0.56, h * 0.62, 0.08, { cast: false, name: 'ShopGlass' });
      box(ctx, flatMat(ctx, '#8B949B', 0.6, 0.3), x0 + w * 0.68, y0 + h * 0.06, D + 0.3, w * 0.26, h * 0.62, 0.14, { name: 'ShopShutter' }); break;
    case 'utility-louver-tower': box(ctx, cream, x0 + w * 0.14, y0, D, w * 0.62, h * 0.92, 2, { name: 'UtilityTower' });
      for (let i = 0; i < 9; i++) box(ctx, dark, x0 + w * 0.2, y0 + h * (0.08 + i * 0.09), D + 2.0, w * 0.5, h * 0.045, 0.06, { cast: false, name: 'UtilityLouver' });
      box(ctx, stone, x0 + w * 0.06, y0 + h * 0.92, D - 0.1, w * 0.84, h * 0.08, 2.3, { name: 'UtilityCap' }); break;
    case 'glass-lift-tower': box(ctx, glass, x0 + w * 0.16, y0, D + 0.4, w * 0.6, h * 0.9, 3.4, { cast: false, name: 'LiftShaft' });
      box(ctx, flatMat(ctx, '#FFE2B0', 0.5), x0 + w * 0.24, y0 + h * 0.14, D + 1.2, w * 0.44, h * 0.34, 1.8, { name: 'LiftCabin' });
      box(ctx, cream, x0 + w * 0.08, y0 + h * 0.9, D + 0.2, w * 0.8, h * 0.1, 3.9, { name: 'LiftHeadroom' }); break;
    case 'window-seat-box': frame(2.5); box(ctx, glass, x0 + w * 0.16, y0 + h * 0.36, D + 0.4, w * 0.68, h * 0.5, 0.07, { cast: false, name: 'SeatGlass' });
      box(ctx, flatMat(ctx, '#C8A87E', 0.9), x0 + w * 0.12, y0 + h * 0.16, D + 0.5, w * 0.76, h * 0.14, 1.9, { name: 'WindowSeat' });
      box(ctx, terra, x0 + w * 0.28, y0 + h * 0.3, D + 1.6, w * 0.16, h * 0.16, 0.4, { name: 'SeatCushion' });
      box(ctx, green, x0 + w * 0.54, y0 + h * 0.3, D + 1.6, w * 0.16, h * 0.16, 0.4, { name: 'SeatCushion2' }); break;
    default: break;
  }
}

function buildHeroBatch1Element(ctx: BuildCtx, el: FacadeElement): void {
  const D = faceZFor(ctx, el);
  const x0 = el.xInches * IN, y0 = el.yInches * IN;
  const w = el.widthInches * IN, h = el.heightInches * IN;
  const depth = elementDepthFt(el);
  const frameMat = flatMat(ctx, customColor(el, '#2E343B'), 0.38, 0.6);
  const woodMat = texturedMat(ctx, 'wood', customColor(el, '#A9713F'), Math.max(2, w), Math.max(2, h), 0.74);
  const rccMat = flatMat(ctx, customColor(el, '#EAE4D8'), 0.86);
  const glass = glassMat(ctx);
  if (el.kind === 'staircase-interior-glazing') {
    const fT = 0.22;
    const cols = Math.max(2, Math.min(4, el.divisions ?? Math.round(el.widthInches / 28)));
    const rows = Math.max(3, Math.min(7, Math.round(el.heightInches / 42)));
    box(ctx, flatMat(ctx, '#353A40', 0.94), x0 + fT, y0 + fT, D - 1.4, w - fT * 2, h - fT * 2, 0.15, { name: 'StairwellBack' });
    const stairMat = flatMat(ctx, '#C8C2B6', 0.88);
    const flights = Math.max(2, Math.min(4, Math.round(el.heightInches / 84)));
    const flH = (h - fT * 2) / flights; const steps = 6;
    for (let fl = 0; fl < flights; fl++) {
      const goR = fl % 2 === 0; const runW = (w - fT * 2) * 0.74;
      const stepW = runW / steps; const stepH = (flH * 0.82) / steps;
      for (let s = 0; s < steps; s++) {
        const sx = goR ? x0 + fT + w * 0.1 + s * stepW : x0 + w - fT - w * 0.1 - (s + 1) * stepW;
        box(ctx, stairMat, sx, y0 + fT + fl * flH + s * stepH, D - 1.15, stepW + 0.05, stepH * 0.65, 0.95, { name: 'InteriorStairStep' });
      }
      box(ctx, stairMat, x0 + fT, y0 + fT + (fl + 1) * flH - 0.35, D - 1.25, w - fT * 2, 0.32, 1.1, { name: 'InteriorLanding' });
    }
    box(ctx, frameMat, x0, y0 + h - fT, D, w, fT, 0.32, { name: 'StairFrameTop' });
    box(ctx, frameMat, x0, y0, D, w, fT, 0.32, { name: 'StairFrameBot' });
    box(ctx, frameMat, x0, y0, D, fT, h, 0.32, { name: 'StairFrameL' });
    box(ctx, frameMat, x0 + w - fT, y0, D, fT, h, 0.32, { name: 'StairFrameR' });
    for (let c = 1; c < cols; c++) box(ctx, frameMat, x0 + (w * c) / cols - 0.08, y0, D + 0.04, 0.16, h, 0.28, { name: 'StairMullion' });
    for (let r = 1; r < rows; r++) box(ctx, frameMat, x0, y0 + (h * r) / rows - 0.07, D + 0.04, w, 0.14, 0.28, { name: 'StairTransom' });
    box(ctx, glass, x0 + fT, y0 + fT, D + 0.08, w - fT * 2, h - fT * 2, 0.06, { cast: false, name: 'StairGlass' });
  } else if (el.kind === 'timber-oculus-slat-screen') {
    const outerR = Math.min(w, h) * 0.34;
    const ringT = Math.max(0.28, Math.min(w, h) * 0.065);
    const innerR = Math.max(0.2, outerR - ringT);
    const cx = x0 + w * 0.5, cy = y0 + h * 0.5;
    const count = Math.max(8, Math.min(28, Math.round(el.widthInches / 4.5)));
    const pitch = w / count; const slatW = pitch * 0.55;
    for (let i = 0; i < count; i++) {
      const sx = x0 + i * pitch + (pitch - slatW) * 0.5;
      const dx = Math.abs(sx + slatW * 0.5 - cx);
      if (dx >= outerR - 0.05) {
        box(ctx, woodMat, sx, y0, D, slatW, h, depth * 0.65, { name: 'OculusSlat' });
      } else {
        const chord = Math.sqrt(Math.max(0, outerR * outerR - dx * dx));
        const botH = Math.max(0, cy - chord - y0); const topY = cy + chord;
        const topH = Math.max(0, y0 + h - topY);
        if (botH > 0.05) box(ctx, woodMat, sx, y0, D, slatW, botH, depth * 0.65, { name: 'OculusSlat' });
        if (topH > 0.05) box(ctx, woodMat, sx, topY, D, slatW, topH, depth * 0.65, { name: 'OculusSlat' });
      }
    }
    const ring = new THREE.Shape(); ring.absarc(cx, cy, outerR, 0, Math.PI * 2, false);
    const hole = new THREE.Path(); hole.absarc(cx, cy, innerR, 0, Math.PI * 2, true);
    ring.holes.push(hole);
    extrudeShape(ctx, woodMat, ring, 0, 0, D, depth, 'OculusTimberRing', 24);
  } else if (el.kind === 'angled-bifold-shutters') {
    const leaves = Math.max(4, Math.min(8, el.divisions ?? Math.round(el.widthInches / 22)));
    const bayW = w / leaves; const leafW = bayW * 0.96; const trackH = 0.2;
    box(ctx, frameMat, x0, y0 + h - trackH, D, w, trackH, 0.35, { name: 'BifoldTrackTop' });
    box(ctx, frameMat, x0, y0, D, w, trackH, 0.35, { name: 'BifoldTrackBot' });
    const leafH = Math.max(0.5, h - trackH * 2);
    const angle = THREE.MathUtils.degToRad(34);
    for (let i = 0; i < leaves; i++) {
      const lx = x0 + (i + 0.5) * bayW;
      const leafMesh = new THREE.Mesh(unitBox, woodMat);
      leafMesh.scale.set(leafW, leafH, 0.14);
      leafMesh.position.set(lx, y0 + trackH + leafH * 0.5, D + depth * 0.45);
      leafMesh.rotation.y = i % 2 === 0 ? angle : -angle;
      leafMesh.castShadow = true; leafMesh.receiveShadow = true;
      leafMesh.name = 'BifoldShutterLeaf';
      addObj(ctx, leafMesh);
    }
  } else if (el.kind === 'curved-rcc-c-frame') {
    const bandT = Math.max(0.55, Math.min(w, h) * 0.125);
    const outer = recessOutline('rounded', x0, y0, w, h);
    const inner = recessOutline('rounded', x0 + bandT, y0 + bandT, w - bandT * 2, h - bandT * 2);
    outer.holes.push(new THREE.Path(inner.getPoints(24)));
    extrudeShape(ctx, rccMat, outer, 0, 0, D, depth, 'CurvedRccCFrame', 18);
    const soffitMat = texturedMat(ctx, 'wood', '#9C6D44', w, depth, 0.68);
    box(ctx, soffitMat, x0 + bandT * 1.4, y0 + h - bandT - 0.08, D + 0.08, Math.max(1, w - bandT * 2.8), 0.08, Math.max(0.2, depth - 0.12), { cast: false, name: 'CurvedWoodSoffit' });
    const ledMat = mat(ctx, 'soffit-glow', () => new THREE.MeshStandardMaterial({ color: '#FFE2B0', emissive: '#FFB35C', emissiveIntensity: 2.6, roughness: 0.35 }));
    for (const f of [0.3, 0.5, 0.7]) {
      cylinder(ctx, ledMat, x0 + w * f, y0 + h - bandT - 0.11, D + depth * 0.52, 0.15, 0.15, 0.04, 12, { cast: false, name: 'SoffitDownlight' });
    }
  } else if (el.kind === 'interlocking-l-frame-band') {
    const legT = Math.max(0.55, Math.min(w * 0.11, 1.0));
    const headT = Math.max(0.55, Math.min(h * 0.075, 1.08));
    const midY = y0 + h * 0.52; const midT = headT * 0.75;
    box(ctx, frameMat, x0, y0 + h - headT, D, w, headT, depth, { name: 'LFrameTop' });
    box(ctx, frameMat, x0, y0, D, legT, h, depth, { name: 'LFrameLegL' });
    box(ctx, frameMat, x0 + w - legT, midY, D, legT, h - (midY - y0), depth, { name: 'LFrameLegUpperR' });
    box(ctx, frameMat, x0 + legT, midY - midT, D, w - legT, midT, depth, { name: 'LFrameMidTie' });
    box(ctx, frameMat, x0, y0, D, w * 0.58, headT, depth, { name: 'LFrameBaseFoot' });
  }
}

function buildHeroBatch2Element(ctx: BuildCtx, el: FacadeElement): void {
  const D = faceZFor(ctx, el);
  const x0 = el.xInches * IN, y0 = el.yInches * IN;
  const w = el.widthInches * IN, h = el.heightInches * IN;
  const depth = elementDepthFt(el);
  const darkMetal = flatMat(ctx, '#2C3138', 0.4, 0.6);
  const woodMat = texturedMat(ctx, 'wood', '#B88D63', Math.max(2, w), Math.max(2, h), 0.74);
  if (el.kind === 'arched-portal-compound-gate') {
    const portalMat = flatMat(ctx, customColor(el, '#F3EFE6'), 0.86);
    const pierW = Math.max(0.85, w * 0.13);
    const headH = Math.max(0.85, h * 0.16);
    const linerT = Math.max(0.22, pierW * 0.28);
    const ow = Math.max(2, w - pierW * 2); const oh = Math.max(2, h - headH);
    const outer = recessOutline('arch', x0, y0, w, h);
    const openHole = recessOutline('arch', x0 + pierW, y0, ow, oh);
    outer.holes.push(new THREE.Path(openHole.getPoints(24)));
    extrudeShape(ctx, portalMat, outer, 0, 0, D, depth, 'ArchedGatePortal', 18);
    const woodOuter = recessOutline('arch', x0 + pierW, y0, ow, oh);
    const woodHole = recessOutline('arch', x0 + pierW + linerT, y0, Math.max(1, ow - linerT * 2), Math.max(1, oh - linerT));
    woodOuter.holes.push(new THREE.Path(woodHole.getPoints(24)));
    extrudeShape(ctx, woodMat, woodOuter, 0, 0, D + 0.12, Math.max(0.3, depth - 0.24), 'ArchedGateWoodLiner', 18);
    const gx = x0 + pierW + linerT; const gw = Math.max(1, ow - linerT * 2); const gh = Math.max(1, oh - linerT);
    const archR = Math.min(gw / 2, gh * 0.42); const gateZ = D + depth * 0.45;
    const bars = Math.max(10, Math.min(26, Math.round(gw * 3.2)));
    for (let i = 0; i < bars; i++) {
      const bx = gx + ((i + 0.5) * gw) / bars;
      const dx = Math.abs(bx - (gx + gw / 2));
      const barH = dx < archR ? gh - archR + Math.sqrt(Math.max(0, archR * archR - dx * dx)) : gh - archR;
      box(ctx, darkMetal, bx - 0.03, y0, gateZ, 0.06, Math.max(0.5, barH), 0.08, { name: 'PortalGateBar' });
    }
    box(ctx, darkMetal, gx, y0 + gh * 0.45, gateZ, gw, 0.1, 0.1, { name: 'PortalGateMidRail' });
    box(ctx, darkMetal, gx + gw / 2 - 0.08, y0, gateZ, 0.16, gh, 0.12, { name: 'PortalGateStile' });
  } else if (el.kind === 'cascading-balcony-planter') {
    const troughMat = texturedMat(ctx, 'wood', customColor(el, '#B88D63'), Math.max(2, w), Math.max(1, h), 0.76);
    const troughH = Math.max(0.8, h * 0.54);
    box(ctx, troughMat, x0, y0, D, w, troughH, depth, { name: 'CascadingPlanterTrough' });
    box(ctx, troughMat, x0 - 0.08, y0 + troughH - 0.16, D - 0.04, w + 0.16, 0.16, depth + 0.1, { name: 'CascadingPlanterRim' });
    const n = Math.max(4, Math.round(el.widthInches / 18));
    const vineMat = flatMat(ctx, '#4E6B47', 0.92);
    for (let i = 0; i < n; i++) {
      const fx = x0 + ((i + 0.5) * w) / n;
      shrub(ctx, fx, y0 + troughH + 0.35, D + depth * 0.52, Math.min(0.65, w / n / 2.2));
      const dropLen = troughH * (i % 2 === 0 ? 1.35 : 0.95);
      for (let v = 0; v < 4; v++) {
        sphere(ctx, vineMat, fx + (v % 2 === 0 ? -0.12 : 0.12), y0 + troughH - 0.15 - (dropLen * (v + 1)) / 4, D + depth + 0.08, 0.18, 'PlanterShrub');
      }
    }
  } else if (el.kind === 'pill-arch-stone-window') {
    const stoneMat = texturedMat(ctx, 'stone', customColor(el, '#C5B8A2'), Math.max(2, w), Math.max(2, h), 0.88);
    const winW = w * 0.48, winH = h * 0.64;
    const wx = x0 + (w - winW) * 0.5, wy = y0 + h * 0.16;
    const pier = new THREE.Shape();
    pier.moveTo(x0, y0); pier.lineTo(x0 + w, y0); pier.lineTo(x0 + w, y0 + h); pier.lineTo(x0, y0 + h); pier.closePath();
    const archHole = recessOutline('arch', wx, wy, winW, winH);
    pier.holes.push(new THREE.Path(archHole.getPoints(24)));
    extrudeShape(ctx, stoneMat, pier, 0, 0, D, depth, 'StoneArchPier', 16);
    const glassMesh = new THREE.Mesh(new THREE.ShapeGeometry(archHole, 16), glassMat(ctx));
    glassMesh.position.z = D + 0.18; glassMesh.name = 'PillArchGlass';
    addObj(ctx, glassMesh);
    box(ctx, darkMetal, wx, wy + winH * 0.22, D + 0.22, winW, 0.1, 0.14, { name: 'PillArchTransom' });
  } else if (el.kind === 'perspective-driveway-apron') {
    const apronMat = texturedMat(ctx, 'stone', customColor(el, '#D6D1C7'), Math.max(4, w), Math.max(4, depth), 0.86);
    box(ctx, apronMat, x0, y0, D + 0.1, w, 0.14, depth, { name: 'DrivewayApron' });
    const carW = w * 0.62, carH = Math.min(5.2, h * 0.72), carX = x0 + (w - carW) * 0.5;
    const bodyM = flatMat(ctx, '#F0EFEA', 0.3, 0.28);
    box(ctx, bodyM, carX, y0 + 0.85, D + 1.2, carW, carH * 0.42, 4.4, { name: 'ApronCarBody' });
    box(ctx, glassMat(ctx), carX + carW * 0.16, y0 + 0.85 + carH * 0.42, D + 1.75, carW * 0.68, carH * 0.34, 3.1, { cast: false, name: 'ApronCarCabin' });
    box(ctx, bodyM, carX + carW * 0.14, y0 + 0.85 + carH * 0.76, D + 1.65, carW * 0.72, 0.22, 3.3, { name: 'ApronCarRoof' });
    for (const fx of [0.16, 0.84]) for (const fz of [1.85, 4.85]) {
      cylinder(ctx, darkMetal, carX + carW * fx, y0 + 0.75, D + fz, 0.75, 0.75, 0.55, 14, { rotZ: Math.PI / 2, name: 'ApronCarWheel' });
    }
  } else if (el.kind === 'architectural-sheet-frame') {
    box(ctx, darkMetal, x0, y0, D + 0.1, w, 0.04, 0.08, { cast: false, name: 'SheetPlotBaseline' });
  }
}


/** Boss-grammar elements (v17.75): real extruded holes, matched counts. */
function buildBossGrammar(
  ctx: BuildCtx, el: FacadeElement,
  rect?: { x0: number; y0: number; w: number; h: number; z: number },
): void {
  const D = rect?.z ?? faceZFor(ctx, el);
  const x0 = rect?.x0 ?? el.xInches * IN;
  const y0 = rect?.y0 ?? el.yInches * IN;
  const w = rect?.w ?? el.widthInches * IN;
  const h = rect?.h ?? el.heightInches * IN;
  const defaults: Record<string, number> = {
    'x-beam-wall-washer': 8, 'voronoi-cnc-jali': 5, 'circle-cutout-pilaster': 5,
    'slotted-ladder-pier': 8, 'niche-bar-parapet': 4, 't-post-glass-rail': 8,
    'scalloped-twin-arch-fascia': 2, 'checkered-ramp-steps': 6,
  };
  const density = Math.max(1, Math.round(el.dynamicParams?.density ?? defaults[el.kind] ?? 8));
  const bodyCol = customColor(el, '#F4EFE4');
  const body = flatMat(ctx, bodyCol, 0.85);
  const secondary = el.secondaryColor ?? '#2B2620';
  const accent = el.accentColor ?? '#B5895E';
  const trim = flatMat(ctx, accent, 0.7);
  const rnd = (i: number) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

  if (el.kind === 'x-beam-wall-washer') {
    const fixture = flatMat(ctx, customColor(el, '#2B2620'), 0.45, 0.55);
    const beamMat = mat(ctx, `xbeam|${secondary}`, () => new THREE.MeshStandardMaterial({
      color: secondary, emissive: new THREE.Color(secondary), emissiveIntensity: 0.85,
      transparent: true, opacity: 0.34, roughness: 1, depthWrite: false, side: THREE.DoubleSide,
    }));
    const cx = x0 + w / 2, cy = y0 + h / 2;
    const reach = Math.min(1, density / 10);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const ex = cx + sx * (w / 2) * reach, ey = cy + sy * (h / 2) * reach;
      const spread = Math.min(w, h) * 0.15;
      const shape = new THREE.Shape();
      shape.moveTo(cx - x0, cy - y0);
      shape.lineTo(ex - x0 - sy * spread, ey - y0 + sx * spread * 0.4);
      shape.lineTo(ex - x0 + sy * spread, ey - y0 - sx * spread * 0.4);
      shape.closePath();
      const m = extrudeShape(ctx, beamMat, shape, x0, y0, D + 0.04, 0.03, 'XBeamWash', 4);
      m.castShadow = false; m.receiveShadow = false;
    }
    box(ctx, fixture, cx - 0.14, cy - 0.42, D + 0.05, 0.28, 0.84, 0.34, { name: 'XBeamFixture' });
    box(ctx, glowMat(ctx), cx - 0.08, cy - 0.3, D + 0.39, 0.16, 0.6, 0.05, { cast: false, name: 'XBeamLens' });
    return;
  }

  if (el.kind === 'voronoi-cnc-jali') {
    const cols = Math.max(2, Math.min(12, density));
    const rows = Math.max(2, Math.min(16, Math.round(cols * h / Math.max(0.1, w))));
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const cx = ((c + 0.5) * w) / cols, cy = ((r + 0.5) * h) / rows;
      const rx = (w / cols) * (0.36 + rnd(i + 3) * 0.13);
      const ry = (h / rows) * (0.36 + rnd(i + 7) * 0.13);
      const pts: [number, number][] = [];
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + rnd(i * 9 + k) * 0.5;
        const rr = 0.8 + rnd(i * 13 + k + 40) * 0.32;
        pts.push([cx + Math.cos(a) * rx * rr, cy + Math.sin(a) * ry * rr]);
      }
      const shape = new THREE.Shape(pts.map(([px, py]) => new THREE.Vector2(px, py)));
      const hole = new THREE.Path(pts.map(([px, py]) =>
        new THREE.Vector2(cx + (px - cx) * 0.58, cy + (py - cy) * 0.58)).reverse());
      shape.holes.push(hole);
      extrudeShape(ctx, body, shape, x0, y0, D + 0.06, 0.24, 'VoronoiCell', 4);
    }
    box(ctx, trim, x0 - 0.06, y0 + h - 0.14, D + 0.02, w + 0.12, 0.16, 0.34, { name: 'VoronoiFrameTop' });
    box(ctx, trim, x0 - 0.06, y0 - 0.02, D + 0.02, w + 0.12, 0.16, 0.34, { name: 'VoronoiFrameBottom' });
    box(ctx, trim, x0 - 0.06, y0, D + 0.02, 0.16, h, 0.34, { name: 'VoronoiFrameSide' });
    box(ctx, trim, x0 + w - 0.1, y0, D + 0.02, 0.16, h, 0.34, { name: 'VoronoiFrameSide' });
    return;
  }

  if (el.kind === 'circle-cutout-pilaster' || el.kind === 'slotted-ladder-pier' || el.kind === 'niche-bar-parapet') {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.lineTo(w, 0); shape.lineTo(w, h); shape.lineTo(0, h); shape.closePath();
    const count = Math.max(1, Math.min(16, density));
    if (el.kind === 'niche-bar-parapet') {
      const copeH = Math.min(0.34, h * 0.12), barZone = h * 0.34;
      const nicheH = h - copeH - barZone;
      for (let i = 0; i < count; i++) {
        const seg = w / count, s = Math.min(seg * 0.52, nicheH * 0.62);
        const sx = seg * i + (seg - s) / 2, sy = (nicheH - s) / 2;
        const hole = new THREE.Path();
        hole.moveTo(sx, sy); hole.lineTo(sx + s, sy); hole.lineTo(sx + s, sy + s); hole.lineTo(sx, sy + s); hole.closePath();
        shape.holes.push(hole);
      }
      extrudeShape(ctx, body, shape, x0, y0, D + 0.04, 0.62, 'NicheParapet', 4);
      const barMat = flatMat(ctx, secondary, 0.4, 0.65);
      for (const f of [0.22, 0.5, 0.78]) {
        cylinder(ctx, barMat, x0 + w / 2, y0 + nicheH + barZone * f, D + 0.36, 0.045, 0.045, w - 0.16, 10, { rotZ: Math.PI / 2, cast: false, name: 'NicheBar' });
      }
      box(ctx, trim, x0 - 0.08, y0 + h - copeH, D, w + 0.16, copeH, 0.78, { name: 'NicheCoping' });
      return;
    }
    const capH = Math.min(0.42, h * 0.05);
    const innerH = h - capH * 2;
    for (let i = 0; i < count; i++) {
      const cy = capH + ((i + 0.5) * innerH) / count;
      if (el.kind === 'circle-cutout-pilaster') {
        const r = Math.min(w * 0.3, (innerH / count) * 0.36);
        const hole = new THREE.Path();
        hole.absarc(w / 2, cy, r, 0, Math.PI * 2, true);
        shape.holes.push(hole);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.035, 8, 28), flatMat(ctx, secondary, 0.7));
        ring.position.set(x0 + w / 2, y0 + cy, D + 0.68);
        ring.name = 'CircleReveal'; ring.castShadow = false;
        addObj(ctx, ring);
      } else {
        const swd = w * 0.58, sh = Math.min((innerH / count) * 0.42, 0.42);
        const sx = (w - swd) / 2, sy = cy - sh / 2;
        const hole = new THREE.Path();
        hole.moveTo(sx, sy); hole.lineTo(sx + swd, sy); hole.lineTo(sx + swd, sy + sh); hole.lineTo(sx, sy + sh); hole.closePath();
        shape.holes.push(hole);
      }
    }
    extrudeShape(ctx, body, shape, x0, y0, D + 0.04, 0.66, el.kind === 'circle-cutout-pilaster' ? 'CirclePilaster' : 'SlottedPier', 20);
    box(ctx, trim, x0 - 0.07, y0 + h - capH, D, w + 0.14, capH, 0.8, { name: 'PierCapital' });
    box(ctx, trim, x0 - 0.07, y0, D, w + 0.14, capH, 0.8, { name: 'PierBase' });
    return;
  }

  if (el.kind === 't-post-glass-rail') {
    const glass = mat(ctx, `tpost-glass|${secondary}`, () => new THREE.MeshPhysicalMaterial({
      color: secondary, transparent: true, opacity: 0.78, roughness: 0.08,
      metalness: 0.05, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.1,
    }));
    const railH = Math.min(0.3, h * 0.1), upH = h * 0.16;
    box(ctx, glass, x0 + 0.05, y0 + upH, D + 0.18, w - 0.1, h - railH - upH, 0.07, { cast: false, name: 'TPostGlass' });
    const postW = Math.min(w * 0.3, Math.max(0.3, density * 0.075));
    box(ctx, body, x0 + (w - postW) / 2, y0 + upH, D + 0.08, postW, h - upH, 0.5, { name: 'TPostStem' });
    box(ctx, body, x0 + (w - postW * 2.1) / 2, y0 + h - railH * 1.15, D + 0.04, postW * 2.1, railH * 1.15, 0.58, { name: 'TPostCap' });
    box(ctx, flatMat(ctx, accent, 0.4, 0.65), x0, y0 + h - railH, D + 0.1, w, railH, 0.24, { name: 'TPostTopRail' });
    box(ctx, body, x0, y0, D + 0.04, w, upH, 0.52, { name: 'TPostUpstand' });
    return;
  }

  if (el.kind === 'scalloped-twin-arch-fascia') {
    const count = Math.max(1, Math.min(6, density));
    const seg = w / count, r = Math.min(seg / 2, h * 0.72);
    const shape = new THREE.Shape();
    shape.moveTo(0, h); shape.lineTo(w, h); shape.lineTo(w, 0);
    for (let i = count - 1; i >= 0; i--) {
      const cx = seg * (i + 0.5);
      shape.lineTo(cx + r, 0);
      shape.absarc(cx, 0, r, 0, Math.PI, false);
      shape.lineTo(seg * i, 0);
    }
    shape.closePath();
    extrudeShape(ctx, flatMat(ctx, secondary, 0.8), shape, x0, y0 - 0.07, D - 0.34, 0.3, 'TwinArchSoffit', 20);
    extrudeShape(ctx, body, shape, x0, y0, D + 0.02, 0.72, 'TwinArchFascia', 20);
    for (let i = 0; i < count; i++) {
      const cx = x0 + seg * (i + 0.5);
      cylinder(ctx, flatMat(ctx, '#2B2620', 0.5, 0.5), cx, y0 + r * 0.45, D + 0.42, 0.025, 0.025, r * 0.85, 8, { cast: false, name: 'PendantRod' });
      sphere(ctx, glowMat(ctx), cx, y0 + r * 0.42, D + 0.42, 0.13, 'PendantLamp');
    }
    return;
  }

  if (el.kind === 'checkered-ramp-steps') {
    const rampW = w * 0.72, depth = 5.5;
    const cols = Math.max(2, Math.min(16, density)), rows = 4;
    const angle = Math.atan2(h, depth);
    const slopeLen = Math.hypot(h, depth);
    const light = flatMat(ctx, bodyCol, 0.75), darkM = flatMat(ctx, secondary, 0.75);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const tileW = rampW / cols, tileL = slopeLen / rows;
      const m = box(ctx, (r + c) % 2 ? darkM : light,
        x0 + c * tileW, y0, D, tileW - 0.02, 0.12, tileL - 0.02,
        { cast: false, name: 'CheckerTile' });
      const t = (r + 0.5) / rows; // 0 back/high -> 1 front/low
      m.position.set(x0 + (c + 0.5) * tileW, y0 + h * (1 - t), D + depth * t);
      m.rotation.x = angle;
    }
    for (const sx of [x0 - 0.09, x0 + rampW - 0.09]) {
      const kerb = box(ctx, trim, sx, y0, D, 0.18, 0.3, slopeLen, { name: 'RampKerb' });
      kerb.position.set(sx + 0.09, y0 + h / 2, D + depth / 2);
      kerb.rotation.x = angle;
    }
    for (let i = 0; i < 3; i++) {
      const sh = (h / 3) * (i + 1);
      box(ctx, i % 2 ? darkM : light, x0 + rampW + 0.06, y0, D + depth - (i + 1) * (depth / 3),
        w * 0.28 - 0.12, Math.max(0.18, sh), depth / 3, { name: 'RampStep' });
    }
  }
}

const ELEMENT_3D_BUILDERS: Record<ElementKind, ElementBuilder> = {
  'arched-portal-compound-gate': buildHeroBatch2Element,
  'cascading-balcony-planter': buildHeroBatch2Element,
  'pill-arch-stone-window': buildHeroBatch2Element,
  'perspective-driveway-apron': buildHeroBatch2Element,
  'architectural-sheet-frame': buildHeroBatch2Element,
  'staircase-interior-glazing': buildHeroBatch1Element,
  'timber-oculus-slat-screen': buildHeroBatch1Element,
  'angled-bifold-shutters': buildHeroBatch1Element,
  'curved-rcc-c-frame': buildHeroBatch1Element,
  'interlocking-l-frame-band': buildHeroBatch1Element,
  'window': buildWindow,
  'toilet-vent': buildWindow,
  'box-bay-window': buildWindow,
  'corner-l-window': buildWindow,
  'staircase-glazing': buildWindow,
  'louvered-ventilator': buildWindow,
  'triple-casement-window': buildWindow,
  'four-track-sliding-window': buildWindow,
  'arched-window': buildWindow,
  'round-window': buildWindow,
  'slit-window': buildWindow,
  'french-window': buildWindow,
  'stone-frame-window': buildWindow,
  'grille-window': buildWindow,
  'ventilator-block': buildWindow,
  'awning-window': buildWindow,
  'fixed-picture-window': buildWindow,
  'casement-transom-window': buildWindow,
  'ribbon-strip-window': buildWindow,
  'projected-stone-sill-window': buildWindow,
  'hopper-window': buildWindow,
  'tilt-and-turn-window': buildWindow,
  'oriel-window': buildWindow,
  'clerestory-window': buildWindow,
  'square-bay-window': buildWindow,
  'corner-window-wrap': buildWindow,
  'skylight-window': buildWindow,
  'louvered-top-window': buildWindow,
  'door': buildDoor,
  'rolling-shutter': buildDoor,
  'open-parking-bay': buildDoor,
  'balcony-back-window-wall': buildBalcony,
  'royal-teak-door': buildDoor,
  'double-foyer-entrance': buildDoor,
  'balcony-glass-slider': buildDoor,
  'glass-panel-door': buildDoor,
  'french-door': buildDoor,
  'door-with-sidelights': buildDoor,
  'door-with-steps': buildDoor,
  'sectional-garage-door': buildDoor,
  'dutch-door': buildDoor,
  'flush-grooved-door': buildDoor,
  'steel-security-door': buildDoor,
  'louvered-door': buildDoor,
  'arched-top-door': buildDoor,
  'pivot-door': buildDoor,
  'bi-fold-door': buildDoor,
  'pocket-sliding-door': buildDoor,
  'six-panel-door': buildDoor,
  'vision-slit-door': buildDoor,
  'carved-teak-door': buildDoor,
  'glass-pivot-door': buildDoor,
  'arched-double-door': buildDoor,
  'main-gate': buildGateCompound,
  'wicket-gate': buildGateCompound,
  'compound-wall': buildGateCompound,
  'gate-pillar': buildGateCompound,
  'gate-transom-grille': buildGateCompound,
  'ms-wood-sliding-gate': buildGateCompound,
  'royal-double-swing-gate': buildGateCompound,
  'pedestrian-wicket-gate': buildGateCompound,
  'compound-wall-panel': buildGateCompound,
  'gate-pillar-led-lamp': buildGateCompound,
  'bi-fold-gate': buildGateCompound,
  'sliding-gate': buildGateCompound,
  'double-swing-gate': buildGateCompound,
  'laser-cut-jaali-gate': buildGateCompound,
  'wooden-plank-gate': buildGateCompound,
  'corrugated-sheet-gate': buildGateCompound,
  'telescopic-sliding-gate': buildGateCompound,
  'arched-top-gate': buildGateCompound,
  'picket-gate': buildGateCompound,
  'mesh-gate': buildGateCompound,
  'cantilever-gate': buildGateCompound,
  'garden-gate': buildGateCompound,
  'ms-designer-gate': buildGateCompound,
  'wood-steel-combo-gate': buildGateCompound,
  'balcony': buildBalcony,
  'cantilever-balcony': buildBalcony,
  'juliet-balcony': buildBalcony,
  'planter-edge-balcony': buildBalcony,
  'corner-balcony': buildBalcony,
  'pergola-top-balcony': buildBalcony,
  'curved-balcony': buildBalcony,
  'privacy-screen-balcony': buildBalcony,
  'double-height-balcony': buildBalcony,
  'bay-balcony': buildBalcony,
  'ac-ledge-balcony': buildBalcony,
  'recessed-balcony': buildBalcony,
  'jaali-front-balcony': buildBalcony,
  'terrace-balcony': buildBalcony,
  'pergola-planter-balcony': buildBalcony,
  'storage-box-balcony': buildBalcony,
  'swing-balcony': buildBalcony,
  'bar-counter-balcony': buildBalcony,
  'french-door-balcony': buildBalcony,
  'hanging-planter-balcony': buildBalcony,
  'glass-corner-balcony': buildBalcony,
  'tpl-balcony-glass-rail': buildBalcony,
  'tpl-balcony-ms-rail': buildBalcony,
  'tpl-balcony-recessed-niche': buildBalcony,
  'tpl-balcony-planter': buildBalcony,
  'tpl-balcony-pergola': buildBalcony,
  'tpl-balcony-curved': buildBalcony,
  'tpl-balcony-double-height': buildBalcony,
  'tpl-balcony-jaali-privacy': buildBalcony,
  'tpl-balcony-frame-box': buildReelElement,
  'tpl-balcony-terrace-swing': buildBalcony,
  'x-beam-wall-washer': buildBossGrammar,
  'voronoi-cnc-jali': buildBossGrammar,
  'circle-cutout-pilaster': buildBossGrammar,
  'slotted-ladder-pier': buildBossGrammar,
  'niche-bar-parapet': buildBossGrammar,
  't-post-glass-rail': buildBossGrammar,
  'scalloped-twin-arch-fascia': buildBossGrammar,
  'checkered-ramp-steps': buildBossGrammar,
  'tpl-balcony-navy-groove': buildBalcony,
  'tpl-balcony-ochre-voronoi': buildBalcony,
  'tpl-balcony-twin-arch': buildBalcony,
  'tpl-balcony-niche-bar': buildBalcony,
  'tpl-balcony-t-post-glass': buildBalcony,
  'tpl-balcony-slotted-pier': buildBalcony,
  'ms-vertical-railing': buildRailing,
  'ms-horizontal-railing': buildRailing,
  'cnc-jaali-rail': buildRailing,
  'ss-pipe-railing': buildRailing,
  'frameless-glass-railing': buildRailing,
  'stone-baluster-railing': buildRailing,
  'wooden-slat-railing': buildRailing,
  'ms-square-tube-railing': buildRailing,
  'wire-rope-railing': buildRailing,
  'perforated-sheet-railing': buildRailing,
  'diagonal-cross-railing': buildRailing,
  'glass-handrail-railing': buildRailing,
  'cast-iron-ornate-railing': buildRailing,
  'wood-ms-hybrid-railing': buildRailing,
  'glass-posts-railing': buildRailing,
  'ms-flat-bar-railing': buildRailing,
  'chain-link-railing': buildRailing,
  'bamboo-railing': buildRailing,
  'terracotta-jaali-railing': buildRailing,
  'cladding-panel': buildCladding,
  'jaali-screen': buildCladding,
  'decorative-panel': buildCladding,
  'leaf-jaali-screen': buildCladding,
  'hpl-wood-plank-wall': buildCladding,
  'travertine-stone-panel': buildCladding,
  'exposed-brick-panel': buildCladding,
  'random-rubble-stone-panel': buildCladding,
  'wpc-wood-panel': buildCladding,
  'acp-panel': buildCladding,
  'cement-texture-panel': buildCladding,
  'vertical-groove-panel': buildCladding,
  'horizontal-slat-panel': buildCladding,
  'tile-cladding-panel': buildCladding,
  'terracotta-panel': buildCladding,
  'metal-mesh-panel': buildCladding,
  'fluted-stone-panel': buildCladding,
  'stacked-stone-panel': buildCladding,
  'brick-jaali-panel': buildCladding,
  'marble-panel': buildCladding,
  'granite-panel': buildCladding,
  'horizontal-groove': buildCladding,
  'thin-lines': buildCladding,
  'slim-strip': buildCladding,
  'parallel-strips': buildCladding,
  'slotted-accent-strip': buildCladding,
  'sandstone-panel': buildCladding,
  'kota-stone-panel': buildCladding,
  'laminate-panel': buildCladding,
  'concrete-board-panel': buildCladding,
  'shingle-panel': buildCladding,
  'sandstone-jaali-panel': buildCladding,
  'diamond-jaali-panel': buildCladding,
  'wood-plank-cladding': buildCladding,
  'staircase-mumty': buildRoofElement,
  'overhead-water-tank': buildRoofElement,
  'roof-pergola-canopy': buildRoofElement,
  'staircase-mumty-room': buildRoofElement,
  'overhead-water-tank-stand': buildRoofElement,
  'sloped-tile-roof': buildRoofElement,
  'lift-headroom': buildRoofElement,
  'skylight': buildRoofElement,
  'solar-panel': buildRoofElement,
  'gable-roof-section': buildRoofElement,
  'hip-roof-section': buildRoofElement,
  'roof-terrace-planter': buildRoofElement,
  'solar-water-heater': buildRoofElement,
  'roof-access-hatch': buildRoofElement,
  'chimney': buildRoofElement,
  'roof-vent': buildRoofElement,
  'terrace-shade-sail': buildRoofElement,
  'roof-garden-bed': buildRoofElement,
  'terrace-pergola-roof': buildRoofElement,
  'horizontal-band': buildStructural,
  'cornice': buildStructural,
  'vertical-fin': buildStructural,
  'decorative-rafters': buildStructural,
  'pergola': buildStructural,
  'plinth-steps': buildStructural,
  'square-column': buildStructural,
  'round-column': buildStructural,
  'arch': buildStructural,
  'drop-wall': buildStructural,
  'wall-base-mass': buildStructural,
  'c-channel-box-band': buildStructural,
  'cantilever-slab-leds': buildStructural,
  'vertical-ms-louver-fins': buildStructural,
  'sunshade-chajja': buildStructural,
  'beam-projection': buildStructural,
  'pilaster': buildStructural,
  'column-capital': buildStructural,
  'plinth-band': buildStructural,
  'corner-pillar-groove': buildStructural,
  'cantilever-slab-projection': buildStructural,
  'drop-beam': buildStructural,
  'architrave-band': buildStructural,
  'stone-quoin-corner': buildStructural,
  'continuous-lintel-band': buildStructural,
  'corner-column-cladding': buildStructural,
  'stepped-parapet-band': buildStructural,
  'wall-light': buildExtra,
  'up-down-light': buildExtra,
  'concealed-light': buildExtra,
  'balcony-ceiling-light': buildExtra,
  'nameplate-plaque': buildExtra,
  'planter-box': buildExtra,
  'exhaust-fan': buildExtra,
  'ac-outdoor-unit': buildExtra,
  'cctv-camera': buildExtra,
  'letter-box': buildExtra,
  'rainwater-pipe': buildExtra,
  'guard-room': buildExtra,
  'car-porch': buildExtra,
  'parking-shed': buildExtra,
  'ac-grill-enclosure': buildExtra,
  'electrical-meter-box': buildExtra,
  'bicycle-stand': buildExtra,
  'outdoor-bench': buildExtra,
  'dustbin-enclosure': buildExtra,
  'clothes-drying-stand': buildExtra,
  'house-number-plaque': buildExtra,
  'wall-mounted-planter': buildExtra,
  'sloped-canopy-roof': buildCornerVilla,
  'corner-wrap-balcony': buildCornerVilla,
  'stone-pillar-band': buildCornerVilla,
  'hanging-planter': buildCornerVilla,
  'planter-bed': buildCornerVilla,
  'tropical-plant': buildCornerVilla,
  'lawn-strip': buildCornerVilla,
  'road-curb': buildCornerVilla,
  'landscape-tree': buildCornerVilla,
  'bollard-light': buildCornerVilla,
  'entrance-steps': buildCornerVilla,
  corbel: buildCornerVilla,
  'corbel-row': buildCornerVilla,
  'dentil-cornice': buildCornerVilla,
  'cove-cornice': buildCornerVilla,
  'wood-slat-slit-screen': buildReelElement,
  'recessed-balcony-wood-soffit': buildReelElement,
  'stone-gate-pillar-planter': buildReelElement,
  'charcoal-grid-panel': buildReelElement,
  'frame-box-balcony': buildReelElement,
  'entrance-wood-sconce-panel': buildReelElement,
  'terrace-glass-planter-railing': buildReelElement,
  'vertical-bar-compound-gate': buildReelElement,
  'external-staircase': buildCornerVilla,
  'curtain-interior': buildCurtainInterior,
  'deep-reveal-window': buildDeepRevealWindow,
  'neem-tree': buildPlantElement,
  'palm-tree': buildPlantElement,
  bougainvillea: buildPlantElement,
  'shrub-plant': buildPlantElement,
  'cantilever-soffit-slab': buildRef9Element,
  'side-return-wall': buildRef9Element,
  'perforated-metal-screen': buildRef9Element,
  'rounded-frame-balcony': buildRef9Element,
  'arched-soffit-balcony': buildRef9Element,
  'timber-louver-shutters': buildRef9Element,
  'geometric-laser-screen': buildRef9Element,
  'car-silhouette': buildRef9Element,
  'scale-figure': buildRef9Element,
  'jharokha-balcony': buildDepth30Element,
  'deep-verandah-colonnade': buildDepth30Element,
  'eggcrate-brise-soleil': buildDepth30Element,
  'angled-fin-array': buildDepth30Element,
  'void-cube-frame': buildDepth30Element,
  'offset-stacked-box': buildDepth30Element,
  'glass-penthouse-box': buildDepth30Element,
  'chhatri-pavilion': buildDepth30Element,
  'barrel-vault-roof': buildDepth30Element,
  'dormer-window': buildDepth30Element,
  'octagonal-turret': buildDepth30Element,
  'double-skin-brick-screen': buildDepth30Element,
  'mashrabiya-screen-box': buildDepth30Element,
  'pooja-niche': buildDepth30Element,
  'tulsi-vrindavan': buildDepth30Element,
  'otta-sitout-platform': buildDepth30Element,
  'torana-gateway-arch': buildDepth30Element,
  'paving-apron': buildDepth30Element,
  'rangoli-threshold': buildDepth30Element,
  'overhanging-branch-frame': buildDepth30Element,
  'neighbour-silhouettes': buildDepth30Element,
  'dappled-tree-shadow': buildDepth30Element,
  'scooter-silhouette': buildDepth30Element,
  'open-casement-shutter': buildDepth30Element,
  'safety-grill-box': buildDepth30Element,
  'retractable-fabric-awning': buildDepth30Element,
  'shopfront-signboard': buildDepth30Element,
  'utility-louver-tower': buildDepth30Element,
  'glass-lift-tower': buildDepth30Element,
  'window-seat-box': buildDepth30Element,
};

/**
 * Recess box 3D (v17.6): same recessDepthInches as the 2D frame.
 * Back wall at the wall face, side returns + wood soffit + floor running
 * out to the front plane, front frame, glass railing for balconies —
 * so you see the back through layered planes, exactly like Ref-1 pin 2.
 */

/** Shape-matched recess outline (v17.10) — same rules as 2D archRecessSvg. */
function recessShapeKind(kind: string): 'rect' | 'rounded' | 'arch' | 'round' {
  if (kind === 'round-window' || kind === 'circular-window') return 'round';
  if (/arched|arch-/.test(kind)) return 'arch';
  if (/rounded|curved/.test(kind)) return 'rounded';
  return 'rect';
}
function recessOutline(shape: string, x: number, y: number, w: number, h: number): THREE.Shape {
  const s = new THREE.Shape();
  if (shape === 'round') { s.absellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, Math.PI * 2); return s; }
  if (shape === 'arch') {
    const r = Math.min(w / 2, h * 0.42);
    s.moveTo(x, y); s.lineTo(x, y + h - r);
    s.absarc(x + w / 2, y + h - r, r, Math.PI, 0, true);
    s.lineTo(x + w, y); s.closePath(); return s;
  }
  const r = Math.min(w, h) * 0.20;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

const RECESS_BOX_SKIP = new Set<string>([
  'pill-arch-stone-window',
  // v17.22 audit fix: projecting kinds already build their own depth;
  // regex false positives are not openings at all.
  'box-bay-window','square-bay-window','oriel-window','corner-l-window',
  'corner-window-wrap','skylight-window','deep-reveal-window','juliet-balcony',
  'ac-outdoor-unit','outdoor-bench','entrance-steps','entrance-wood-sconce-panel',
  // Balconies already build their own frame + glass railing (no doubling).
  'balcony','cantilever-balcony','planter-edge-balcony','corner-balcony',
  'pergola-top-balcony','curved-balcony','privacy-screen-balcony',
  'double-height-balcony','bay-balcony','ac-ledge-balcony','recessed-balcony',
  'jaali-front-balcony','terrace-balcony','pergola-planter-balcony',
  'storage-box-balcony','swing-balcony','bar-counter-balcony',
  'french-door-balcony','hanging-planter-balcony','glass-corner-balcony',
  'frame-box-balcony','recessed-balcony-wood-soffit','rounded-frame-balcony',
  'arched-soffit-balcony','corner-wrap-balcony','jharokha-balcony',
]);
function buildRecessBox(ctx: BuildCtx, el: FacadeElement): void {
  if (!supportsRecessKind(el.kind) || RECESS_BOX_SKIP.has(String(el.kind))) return;
  // Holed windows already build a true inward recess tunnel in buildWindow.
  if (ELEMENT_CATEGORY_BY_KIND[el.kind] === 'windows' && isHoled(ctx, el)) return;
  const depthIn = clampRecessDepthInches(
    el.recessDepthInches ?? getDefaultRecessDepthInches(el.kind));
  if (depthIn <= 0) return;
  const D = faceZFor(ctx, el);
  const x0 = el.xInches * IN, y0 = el.yInches * IN;
  const w = el.widthInches * IN, h = el.heightInches * IN;
  const depth = depthIn * IN;
  const t = 0.16;
  const wallHex = floorColorAt(ctx, y0 + h * 0.5);
  const baseWall = wallHex === '#FFFFFF' ? '#EFEAE0' : wallHex;
  const ret = flatMat(ctx, shadeHex(baseWall, 0.9), 0.9);
  const retDark = flatMat(ctx, shadeHex(baseWall, 0.82), 0.92);
  const wood = texturedMat(ctx, 'wood', '#8A5E38', Math.max(2, w), Math.max(1, depth), 0.7);
  const frame = flatMat(ctx, FRAME_COLOR, 0.36, 0.65);
  const shape = recessShapeKind(String(el.kind));
  if (shape !== 'rect') {
    // Tunnel ring: outer outline with inner outline as hole, extruded the
    // full recess depth — returns/soffit/floor follow the curved outline.
    const inset = Math.min(w, h) * 0.09;
    const outer = recessOutline(shape, x0, y0, w, h);
    const innerPath = recessOutline(shape, x0 + inset, y0 + inset * 0.7, w - inset * 2, h - inset * 1.4);
    outer.holes.push(new THREE.Path(innerPath.getPoints(24)));
    const tunnel = new THREE.Mesh(
      new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false, curveSegments: 16 }),
      retDark);
    tunnel.position.z = D; tunnel.name = 'RecessTunnelCurved';
    tunnel.castShadow = true; tunnel.receiveShadow = true; addObj(ctx, tunnel);
    // v17.22: no dark back plate — it covered the fenestra/leaf behind it.
    const fz2 = D + depth;
    const ring = recessOutline(shape, x0, y0, w, h);
    ring.holes.push(new THREE.Path(
      recessOutline(shape, x0 + 0.09, y0 + 0.09, w - 0.18, h - 0.18).getPoints(24)));
    const front = new THREE.Mesh(
      new THREE.ExtrudeGeometry(ring, { depth: 0.1, bevelEnabled: false, curveSegments: 16 }),
      frame);
    front.position.z = fz2; front.name = 'RecessFrontFrameCurved'; addObj(ctx, front);
    return;
  }
  // v17.22: no dark back plate — the element itself (fenestra pane, door
  // leaf, balcony interior) is the recess back plane and must stay visible.
  // side returns
  box(ctx, ret, x0 - t, y0, D, t, h, depth, { name: 'RecessReturnL' });
  box(ctx, retDark, x0 + w, y0, D, t, h, depth, { name: 'RecessReturnR' });
  // ceiling soffit underside (wood) + floor plane
  box(ctx, wood, x0 - t, y0 + h, D, w + t * 2, t, depth, { name: 'RecessSoffit' });
  box(ctx, retDark, x0 - t, y0 - t, D, w + t * 2, t, depth, { name: 'RecessFloor' });
  // front opening frame at the front plane
  const fz = D + depth;
  box(ctx, frame, x0 - t, y0 + h, fz, w + t * 2, t * 1.4, 0.1, { name: 'RecessFrontTop' });
  box(ctx, frame, x0 - t, y0 - t * 1.4, fz, w + t * 2, t * 1.4, 0.1, { name: 'RecessFrontBottom' });
  box(ctx, frame, x0 - t * 1.4, y0, fz, t * 1.4, h, 0.1, { name: 'RecessFrontL' });
  box(ctx, frame, x0 + w, y0, fz, t * 1.4, h, 0.1, { name: 'RecessFrontR' });
}

function buildElement(ctx: BuildCtx, el: FacadeElement, index: number): void {
  if ((el.dynamicArray ?? 1) > 1) {
    arrayCopies(el).forEach((copy, i) => buildElement(ctx, copy, index * 10 + i));
    return;
  }
  const builder = ELEMENT_3D_BUILDERS[el.kind];
  if (!builder) {
    console.error(
      `[FacadeStudio] No 3D builder registered for element kind "${el.kind}" — ` +
        'every design element must ship with a faithful 3D builder (Zeeshan, 2026-12-08).'
    );
    return;
  }
  const prev = ctx.currentGroup;
  const g = new THREE.Group();
  g.name = elementGroupName(ctx, el, index);
  g.userData.elementId = el.id;
  g.userData.elementKind = el.kind;
  // Terrace objects sit ON the terrace behind the parapet (not floating
  // outboard of the wall face); side gates/compound sit at the side
  // boundary line (8 ft yard), in the opening split into the setting wall.
  const cat = ELEMENT_CATEGORY_BY_KIND[el.kind];
  let offsetZ = 0;
  if (cat === 'roof-terrace') {
    const extents: Partial<Record<ElementKind, number>> = {
      'hip-roof-section': 4.9,
      'gable-roof-section': 2.9,
      'sloped-tile-roof': 2.86,
      'terrace-pergola-roof': 2.5,
      'roof-pergola-canopy': 2.5,
      'terrace-shade-sail': 3.4,
      'solar-panel': 2.8,
      'solar-water-heater': 2.5,
      'overhead-water-tank': 2.8,
      'overhead-water-tank-stand': 2.8,
      skylight: 2.8,
      chimney: 2.3,
      'roof-vent': 2.15,
      'roof-access-hatch': 3.04,
      'staircase-mumty': 3.2,
      'staircase-mumty-room': 3.2,
      'lift-headroom': 3.2,
      'roof-garden-bed': 2.49,
      'roof-terrace-planter': 2.49,
    };
    offsetZ = -((extents[el.kind] ?? 3) + 0.75);
  } else if (cat === 'gates-compound' && ctx.side && ctx.side !== 'front') {
    offsetZ = 7.55;
  }
  g.position.z = offsetZ;
  if (cat === 'roof-terrace' && el.yInches >= ctx.model.parapetTopInches - 6) g.position.y = -ctx.model.parapetHeightInches * IN;
  (prev ?? ctx.group).add(g);
  ctx.currentGroup = g;
  try {
    builder(ctx, el);
    buildRecessBox(ctx, el);
    // Premium ALL elements (v17.77, old 3D parity): real architrave/cap/
    // sill/inlay/hardware geometry for every non-Window kind; edge pieces
    // only so perforated holes stay open. Premium Off = old look.
    if (readStoredPremium() && el.kind !== 'window') {
      const cls = premiumClassOf(el.kind, cat);
      const x0 = el.xInches * IN, y0 = el.yInches * IN;
      const w = Math.max(0.2, el.widthInches * IN), h = Math.max(0.2, el.heightInches * IN);
      const F = faceZFor(ctx, el);
      const a = Math.max(0.12, Math.min(0.34, Math.min(w, h) * 0.07));
      const stone = texturedMat(ctx, 'stone', el.color || '#EDE4D2', w, 1, 0.82);
      const dark = flatMat(ctx, el.secondaryColor || '#2A3440', 0.88);
      const trim = flatMat(ctx, el.accentColor || '#B5895E', 0.35, 0.8);
      if (cls === 'plant') {
        box(ctx, stone, x0 + w * 0.06, y0, F - 0.1, w * 0.88, 0.16, 0.5, { name: 'PremiumPlanterLip' });
        box(ctx, trim, x0 + w * 0.06, y0 + 0.16, F + 0.38, w * 0.88, 0.035, 0.05, { cast: false, name: 'PremiumInlay' });
      } else if (cls === 'light') {
        box(ctx, trim, x0 - a * 0.4, y0 - a * 0.4, F - 0.05, w + a * 0.8, a * 0.4, 0.42, { name: 'PremiumFixture' });
        box(ctx, trim, x0 - a * 0.4, y0 + h, F - 0.05, w + a * 0.8, a * 0.4, 0.42, { name: 'PremiumFixture' });
      } else {
        box(ctx, stone, x0 - a, y0 - a * 0.35, F - 0.05, a, h + a * 1.35, 0.42, { name: 'PremiumArchitrave' });
        box(ctx, stone, x0 + w, y0 - a * 0.35, F - 0.05, a, h + a * 1.35, 0.42, { name: 'PremiumArchitrave' });
        box(ctx, stone, x0 - a, y0 + h, F - 0.05, w + a * 2, a, 0.42, { name: 'PremiumArchitrave' });
        box(ctx, dark, x0 - 0.045, y0, F + 0.3, 0.045, h, 0.07, { cast: false, name: 'PremiumShadowGap' });
        box(ctx, dark, x0 + w, y0, F + 0.3, 0.045, h, 0.07, { cast: false, name: 'PremiumShadowGap' });
        box(ctx, trim, x0 - a * 0.68, y0 + 0.05, F + 0.38, 0.035, Math.max(0.1, h - 0.1), 0.045, { cast: false, name: 'PremiumInlay' });
        box(ctx, trim, x0 + w + a * 0.68 - 0.035, y0 + 0.05, F + 0.38, 0.035, Math.max(0.1, h - 0.1), 0.045, { cast: false, name: 'PremiumInlay' });
        if (cls === 'opening' || cls === 'door' || cls === 'gate' || cls === 'roof' || cls === 'structural' || cls === 'railing' || cls === 'balcony')
          box(ctx, stone, x0 - a * 1.25, y0 + h + a * 0.55, F - 0.12, w + a * 2.5, a * 0.55, 0.62, { name: 'PremiumCap' });
        if (cls === 'opening' || cls === 'door' || cls === 'panel' || cls === 'structural' || cls === 'balcony' || cls === 'foreground') {
          box(ctx, stone, x0 - a * 1.2, y0 - a * 0.62, F - 0.1, w + a * 2.4, a * 0.55, 0.72, { name: 'PremiumSill' });
          box(ctx, trim, x0 - a * 1.2, y0 - a * 0.12, F + 0.58, w + a * 2.4, 0.035, 0.045, { cast: false, name: 'PremiumSillInlay' });
        }
        if (cls === 'door' || cls === 'gate') {
          box(ctx, trim, x0 + w - Math.max(0.22, w * 0.09), y0 + h * 0.44, F + 0.42, 0.09, Math.max(0.5, h * 0.16), 0.09, { cast: false, name: 'PremiumHandle' });
          for (const fy of [0.22, 0.78]) box(ctx, trim, x0 + 0.05, y0 + h * fy, F + 0.42, 0.16, Math.max(0.18, h * 0.06), 0.07, { cast: false, name: 'PremiumHinge' });
        }
        if (cls === 'railing' || cls === 'balcony') {
          box(ctx, trim, x0 - 0.06, y0 + h - 0.02, F + 0.34, w + 0.12, 0.09, 0.12, { cast: false, name: 'PremiumHandrailCap' });
          box(ctx, dark, x0, y0, F + 0.3, w, 0.1, 0.1, { cast: false, name: 'PremiumShoe' });
        }
        if (cls === 'panel') for (const [fx, fy] of [[0.05, 0.07], [0.95, 0.07], [0.05, 0.93], [0.95, 0.93]] as const)
          box(ctx, trim, x0 + w * fx - 0.045, y0 + h * fy - 0.045, F + 0.42, 0.09, 0.09, 0.06, { cast: false, name: 'PremiumFixing' });
      }
    }
    // v17.91 parity overlay (explicit controls + dynamic state/params),
    // same shared geometry as Studio 3D Pro.
    {
      const F = faceZFor(ctx, el);
      const b = elBox(el, F, elementDepthFt(el), floorColorAt(ctx, (el.yInches + el.heightInches / 2) * IN));
      b.compoundZ = F - 0.55;
      const kit: DesignKit = {
        clay: false,
        box: (parent, m, x, y, z, w, h, d) => {
          const mesh = new THREE.Mesh(unitBox, m);
          mesh.position.set(x + w / 2, y + h / 2, z + d / 2);
          mesh.scale.set(Math.max(0.01, w), Math.max(0.01, h), Math.max(0.01, d));
          mesh.castShadow = !m.transparent; mesh.receiveShadow = true;
          parent.add(mesh);
        },
        cyl: (parent, m, cx, yb, cz, r, hh) => {
          const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, hh, 14), m);
          mesh.position.set(cx, yb + hh / 2, cz); mesh.castShadow = true; parent.add(mesh);
        },
        sphere: (parent, m, cx, cy, cz, r) => {
          const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m);
          mesh.position.set(cx, cy, cz); mesh.castShadow = true; parent.add(mesh);
        },
        extrude: (parent, m, shape, x, y, z, d) => {
          const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.02, d), bevelEnabled: false }), m);
          mesh.position.set(x, y, z); mesh.castShadow = true; parent.add(mesh);
        },
        bar: (parent, m, x1, y1, x2, y2, z, t = 0.08, d = 0.12) => {
          const len = Math.hypot(x2 - x1, y2 - y1); if (len < 0.02) return;
          const mesh = new THREE.Mesh(unitBox, m);
          mesh.scale.set(len, t, d); mesh.position.set((x1 + x2) / 2, (y1 + y2) / 2, z + d / 2);
          mesh.rotation.z = Math.atan2(y2 - y1, x2 - x1); parent.add(mesh);
        },
        mat: (_kind, hex, opts) => new THREE.MeshStandardMaterial({
          color: hex, roughness: opts?.roughness ?? 0.8, metalness: opts?.metalness ?? 0,
          transparent: (opts?.opacity ?? 1) < 1, opacity: opts?.opacity ?? 1,
        }),
        led: (hex) => new THREE.MeshStandardMaterial({
          color: hex || '#FFD98A', emissive: new THREE.Color(hex || '#FFD98A'), emissiveIntensity: 1.6, roughness: 0.4,
        }),
      };
      buildParityOverlay(kit, g, el, b, cat);
    }
  } finally {
    ctx.currentGroup = prev;
  }
  // Honour 2D mirror / vertical-flip state in 3D (reflect about the
  // element centre; renderer flips winding for negative scale).
  if (el.mirrored || el.flippedVertical) {
    const cx = (el.xInches + el.widthInches / 2) * IN;
    const cy = (el.yInches + el.heightInches / 2) * IN;
    const baseY = g.position.y;
    g.scale.set(el.mirrored ? -1 : 1, el.flippedVertical ? -1 : 1, 1);
    g.position.set(el.mirrored ? cx * 2 : 0, el.flippedVertical ? cy * 2 + baseY : baseY, g.position.z);
  }
}

// v17.58: model exports (GLB/SKP/OBJ) live in Studio 3D only —
// this old 3D engine is view-only (Zeeshan).

interface ThreeDPreviewProps {
  /** Front elevation model. */
  model: ElevationModel;
  elements: readonly FacadeElement[];
  /** Side being designed (Ortho shows this side). */
  activeSide?: FacadeSide;
  /** Side combined with Front at the corner. */
  cornerSide?: 'left' | 'right';
  sideWidthsFeet?: Record<FacadeSide, number>;
  floorColors: Record<number, string>;
  floorFinishes?: Record<number, WallFinish>;
  floorMaterials?: Record<number, FloorMaterialAssignment>;
  parapetStyle?: ParapetStyle;
  parapetColors?: ParapetColors;
  onClose: () => void;
  /** Base name for render-sheet files (set by App from project name). */
  glbFileName?: string;
  /**
   * Embedded mode (Detailing Sheet side panel): fills its parent box and
   * hides all HUD/toolbar chrome, leaving a clean live corner view that
   * can still be orbited and prints with the sheet.
   */
  embedded?: boolean;
  /** Ortho Render Sheet: real-geometry Photoreal/Clay/Path Traced, never Exact Colour. */
  sheetRenderMode?: 'photoreal' | 'clay' | 'pathtraced' | null;
  sheetCamera?: 'ortho' | 'hero';
  /** Stage 4: Path Traced sheet raster fallback (back to Photoreal). */
  onSheetRasterFallback?: () => void;
  /** Base file name for the path-traced sheet PNG. */
  sheetFileBase?: string;
  /**
   * Stage 2 N8AO depth. Controlled by the Render Sheet (default on
   * Photoreal, off Clay); undefined = preview owns the toggle (on).
   */
  aoEnabled?: boolean;
  /** Stage 9 AO engine, controlled by the Render Sheet; undefined = preview toggle. */
  aoMode?: ArchAoMode;
  /** Stage 9 HDRI sky environment, controlled by the Render Sheet; undefined = preview toggle. */
  hdriEnabled?: boolean;
  /** Drag-and-drop in 3D: current selection (shared with 2D). */
  selectedId?: string | null;
  onSelectElement?: (id: string | null) => void;
  onMoveElement?: (id: string, xInches: number, yInches: number) => void;
  /** SketchUp-style 3D editing: resize / push-pull / move patches. */
  onUpdateElement?: (id: string, patch: Partial<FacadeElement>, options?: { skipHistory?: boolean }) => void;
  onBeginHistoryBatch?: () => void;
  /** Library element being dragged over the 3D view (ghost preview). */
  libraryDrag?: { kind: ElementKind; clientX: number; clientY: number } | null;
  onLibraryGhost?: (placement: Omit<FacadeElement, 'id'> | null) => void;
  /** Click-to-place: library kind armed, next wall click places it. */
  armedKind?: ElementKind | null;
  onPlaceElement?: (placement: Omit<FacadeElement, 'id'>) => void;
  onCancelArm?: () => void;
}

function collectProtectedTextures(): Set<THREE.Texture> {
  const s = new Set<THREE.Texture>();
  for (const t of textureCache.values()) s.add(t);
  for (const t of normalCache.values()) s.add(t);
  for (const t of roughnessCache.values()) s.add(t);
  for (const t of libraryTexCache.values()) { s.add(t.map); s.add(t.normal); s.add(t.roughness); }
  for (const v of vendorTextures.values()) s.add(v.texture);
  return s;
}
function disposeMaterial(m: THREE.Material, protectedTex: Set<THREE.Texture>): void {
  const std = m as THREE.MeshStandardMaterial;
  for (const key of ['map', 'bumpMap', 'roughnessMap', 'normalMap'] as const) {
    const t = std[key] as THREE.Texture | null | undefined;
    if (t && !protectedTex.has(t)) t.dispose();
  }
  m.dispose();
}
function disposeGroup(group: THREE.Group): void {
  const protectedTex = collectProtectedTextures();
  group.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) (mesh as THREE.InstancedMesh).dispose();
    if (mesh.geometry && !SHARED_UNIT_GEOS.has(mesh.geometry) && mesh.geometry !== unitBoxEdges) mesh.geometry.dispose();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((m) => disposeMaterial(m, protectedTex));
    else if (mat) disposeMaterial(mat, protectedTex);
  });
  group.clear();
}

export function ThreeDPreview({
  model,
  elements,
  activeSide = 'front',
  cornerSide = 'left',
  sideWidthsFeet,
  floorColors,
  floorFinishes,
  floorMaterials,
  parapetStyle = 'simple',
  parapetColors,
  onClose,
  glbFileName,
  embedded = false,
  sheetRenderMode = null,
  sheetCamera = 'ortho',
  onSheetRasterFallback,
  sheetFileBase,
  aoEnabled,
  aoMode: aoModeProp,
  hdriEnabled: hdriEnabledProp,
  selectedId = null,
  onSelectElement,
  onMoveElement,
  onUpdateElement,
  onBeginHistoryBatch,
  libraryDrag = null,
  onLibraryGhost,
  armedKind = null,
  onPlaceElement,
  onCancelArm,
}: ThreeDPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const perspectiveCameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orthoCameraRef = useRef<THREE.OrthographicCamera | null>(null);
  const activeCameraRef = useRef<
    THREE.PerspectiveCamera | THREE.OrthographicCamera | null
  >(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const contentRef = useRef<THREE.Group | null>(null);
  const sunRef = useRef<THREE.DirectionalLight | null>(null);
  const hemisphereRef = useRef<THREE.HemisphereLight | null>(null);
  const fillRef = useRef<THREE.DirectionalLight | null>(null);
  const groundBounceRef = useRef<THREE.DirectionalLight | null>(null);
  const skyMaterialRef = useRef<THREE.ShaderMaterial | null>(null);
  const cloudsRef = useRef<THREE.Group | null>(null);
  const baseDistRef = useRef(60);
  const prevDimsRef = useRef({ w: 0, h: 0 });
  const designSignatureRef = useRef<string | null>(null);
  const hudRef = useRef({ az: DEFAULT_CAMERA.azimuth, el: DEFAULT_CAMERA.elevation, zoom: 1 });
  const [hud, setHud] = useState({ ...hudRef.current });
  const [fps, setFps] = useState(0);
  const [preset, setPreset] = useState<CameraPresetId>(sheetRenderMode ? (sheetCamera === 'hero' ? 'corner' : 'ortho') : 'corner');
  const [openMenu, setOpenMenu] = useState<'view'|'look'|'tools'|'download'|null>(null);
  const presetRef = useRef<CameraPresetId>(sheetRenderMode ? (sheetCamera === 'hero' ? 'corner' : 'ortho') : 'corner');
  const [match2d, setMatch2d] = useState(false);
  const [sketchUpLook, setSketchUpLook] = useState(false);
  const [suStyle, setSuStyle] = useState<'textures' | 'shaded' | 'hidden' | 'mono'>('textures');
  const studioCtrlRef = useRef<ArchThreeStudioController | null>(null);
  const [studioMode, setStudioMode] = useState<ThreeStudioMode>(sheetRenderMode === 'clay' ? 'sketchup-clay' : 'standard');
  // Stage 2 AO toggle (preview-owned when the sheet does not control it).
  const [aoOn, setAoOn] = useState(true);
  // Stage 9: AO engine + HDRI sky toggles (persisted per device).
  const [aoMode, setAoMode] = useState<ArchAoMode>(() => readStoredAoMode());
  const [hdriOn, setHdriOn] = useState<boolean>(() => readStoredHdriEnabled());
  const aoModeEffective = aoModeProp ?? aoMode;
  const hdriEffective = hdriEnabledProp ?? hdriOn;
  const aoModeEffectiveRef = useRef(aoModeEffective);
  aoModeEffectiveRef.current = aoModeEffective;
  const hdriEffectiveRef = useRef(hdriEffective);
  hdriEffectiveRef.current = hdriEffective;
  const pmremRef = useRef<THREE.PMREMGenerator | null>(null);
  const roomEnvTexRef = useRef<THREE.Texture | null>(null);
  const hdriEnvTexRef = useRef<THREE.Texture | null>(null);
  const hdriSunDirRef = useRef<{ x: number; y: number; z: number } | null>(null);
  const hdriLightingModeRef = useRef<string | null>(null);
  const hdriRegenTimerRef = useRef<number | null>(null);
  const match2dRef = useRef(false);
  match2dRef.current = match2d;
  const studioModeRef = useRef(studioMode);
  studioModeRef.current = studioMode;
  const aoComposerRef = useRef<ArchAoComposer | null>(null);
  const aoLoadingRef = useRef(false);
  const aoFailedRef = useRef(false);
  const aoEffectiveRef = useRef(false);
  const [sunSettings, setSunSettings] = useState<ArchSunSettings>(() => readStoredSunSettings());
  // Stage 10 fenestra interior warmth follows Day/Golden/Dusk.
  const fenestraWarmRef = useRef(0);
  fenestraWarmRef.current =
    sunSettings.lightingMode === 'dusk' ? 1 : sunSettings.lightingMode === 'golden-hour' ? 0.45 : 0;
  const studioSigRef = useRef<string | null>(null);
  useEffect(() => {
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<ArchSunSettings>).detail;
      if (detail) setSunSettings(detail);
    };
    window.addEventListener(ARCH_SUN_SYNC_EVENT, onSync);
    return () => window.removeEventListener(ARCH_SUN_SYNC_EVENT, onSync);
  }, []);
  // Real sun: position the Three.js directional light from the same
  // azimuth/altitude that drives the 2D SVG shadows (archSunCalc), so
  // shadow direction/length agree between views. Legacy fixed placement
  // when real-sun mode is off.
  useEffect(() => {
    const sun = sunRef.current;
    if (!sun) return;
    const m = propsRef.current.model;
    const W = m.plotWidthInches * IN;
    const H = m.totalHeightInches * IN;
    const D = buildingDepthFt(W, propsRef.current.sideWidthsFeet, propsRef.current.cornerSide);
    const cx = W / 2;
    const cz = D / 2;
    const host = containerRef.current;
    if (sunSettings.realSunEnabled) {
      const real = realSunShadow(sunSettings);
      const dist = 150;
      sun.position.set(
        cx + real.sunVector.x * dist,
        Math.max(6, H * 0.42 + real.sunVector.y * dist),
        cz + real.sunVector.z * dist
      );
      sun.target.position.set(cx, H * 0.42, cz);
      if (host) {
        host.dataset.sunAzimuth = real.azimuthDeg.toFixed(1);
        host.dataset.sunAltitude = real.altitudeDeg.toFixed(1);
        host.dataset.sunPosition = sun.position.toArray().map((v) => v.toFixed(1)).join(',');
      }
    } else {
      sun.position.set(cx + 80, 64, cz + 36);
      sun.target.position.set(cx, 12, cz);
      if (host) {
        delete host.dataset.sunAzimuth;
        delete host.dataset.sunAltitude;
        host.dataset.sunPosition = sun.position.toArray().map((v) => v.toFixed(1)).join(',');
      }
    }
    sun.target.updateMatrixWorld();
    fitSunShadowFrustum(sun);
  }, [sunSettings, model, sideWidthsFeet, cornerSide]);
  const [archCamera, setArchCamera] = useState<ArchCameraPreset>('corner-3d');
  const renderRestoreStudioRef = useRef<ThreeStudioMode>('standard');
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [vendorPanelOpen, setVendorPanelOpen] = useState(false);
  const [vendorSlot, setVendorSlot] = useState('stone');
  const [vendorTileFt, setVendorTileFt] = useState(4);
  const [vendorRotation, setVendorRotation] = useState(0);
  const [vendorRoughness, setVendorRoughness] = useState(0.7);
  const [vendorStatus, setVendorStatus] = useState('');
  const [vendorVersion, setVendorVersion] = useState(0);
  const exactAppliedRef = useRef(false);
  const suAppliedRef = useRef(false);
  const sketchUpLookRef = useRef(false);
  sketchUpLookRef.current = sketchUpLook;
  const suStyleRef = useRef(suStyle);
  suStyleRef.current = suStyle;
  const suOverlayRef = useRef<THREE.Group | null>(null);
  const suSelectionRef = useRef<THREE.BoxHelper | null>(null);
  const renderRestoreSuRef = useRef(false);
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const renderRestoreExactRef = useRef(false);
  const [rendering4k, setRendering4k] = useState(false);
  const [renderModeOpen, setRenderModeOpen] = useState(false);
  const [sheetPathReady, setSheetPathReady] = useState(false);
  const renderModeOpenRef = useRef(false);
  const exportingRef = useRef(false);
  const propsRef = useRef({ model, elements, floorColors, floorFinishes, floorMaterials, parapetStyle, parapetColors, activeSide, cornerSide, sideWidthsFeet, sheetRenderMode, sheetCamera });
  propsRef.current = { model, elements, floorColors, floorFinishes, floorMaterials, parapetStyle, parapetColors, activeSide, cornerSide, sideWidthsFeet, sheetRenderMode, sheetCamera };
  const markShadowsDirty = useCallback(() => {
    if (rendererRef.current) rendererRef.current.shadowMap.needsUpdate = true;
  }, []);
  const fitSunShadowFrustum = useCallback((sun: THREE.DirectionalLight) => {
    const m = propsRef.current.model;
    const W = m.plotWidthInches * IN;
    const H = m.totalHeightInches * IN;
    const D = buildingDepthFt(W, propsRef.current.sideWidthsFeet, propsRef.current.cornerSide);
    const span = Math.max(26, Math.max(W, H, D) * 0.95 + 12);
    sun.shadow.camera.left = -span; sun.shadow.camera.right = span;
    sun.shadow.camera.top = span; sun.shadow.camera.bottom = -span;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = Math.max(320, span * 5);
    sun.shadow.camera.updateProjectionMatrix();
    markShadowsDirty();
  }, [markShadowsDirty]);
  const fitActiveOrthoCamera = useCallback((camera: THREE.OrthographicCamera, aspect: number) => {
    const m = propsRef.current.model;
    const side = propsRef.current.activeSide;
    const W = m.plotWidthInches * IN;
    const D = buildingDepthFt(W, propsRef.current.sideWidthsFeet, propsRef.current.cornerSide);
    const sideW = side === 'front' || side === 'rear' ? W : (propsRef.current.sideWidthsFeet?.[side] ?? D);
    fitFrontOrthoCamera(camera, side === 'front' || side === 'rear' ? m : sideModelFor(m, sideW + 7), aspect);
  }, []);
  // Shadow map is on-demand (autoUpdate=false): ANY scene/light/look change
  // must dirty it or shadows go stale. This effect covers prop-driven changes;
  // imperative paths (rebuild/studio/SU/exact/drag) call markShadowsDirty too.
  useEffect(() => { markShadowsDirty(); });

  const updateHud = useCallback(() => {
    const camera = activeCameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    const off = camera.position.clone().sub(controls.target);
    const len = Math.max(1, off.length());
    const az = (Math.atan2(off.x, off.z) * 180) / Math.PI;
    const el = (Math.asin(THREE.MathUtils.clamp(off.y / len, -1, 1)) * 180) / Math.PI;
    const zoom = camera instanceof THREE.OrthographicCamera
      ? camera.zoom
      : baseDistRef.current / len;
    const prev = hudRef.current;
    if (
      Math.abs(az - prev.az) >= 0.5 ||
      Math.abs(el - prev.el) >= 0.5 ||
      Math.abs(zoom - prev.zoom) >= 0.05
    ) {
      hudRef.current = { az, el, zoom };
      setHud({ az, el, zoom });
    }
  }, []);

  const placeCamera = useCallback((presetId: CameraPresetId) => {
    const perspectiveCamera = perspectiveCameraRef.current;
    const orthoCamera = orthoCameraRef.current;
    const controls = controlsRef.current;
    const m = propsRef.current.model;
    if (!perspectiveCamera || !orthoCamera || !controls) return;
    const W = m.plotWidthInches * IN;
    const H = m.totalHeightInches * IN;
    const D = buildingDepthFt(W, propsRef.current.sideWidthsFeet, propsRef.current.cornerSide);

    // Kill any pending damping momentum so a preset lands exactly on its
    // framing instead of drifting afterwards (flushing with update()
    // only decayed the residual, then applied the rest to the preset).
    clearOrbitResidual(controls);

    if (presetId === 'ortho') {
      const container = containerRef.current;
      const aspect = container && container.clientHeight > 0
        ? container.clientWidth / container.clientHeight
        : 1;
      // Ortho shows the SELECTED side (Front / Left / Right) flat, exact
      // colour, 1:1 — camera square-on to that wall.
      const side = propsRef.current.activeSide;
      const sideW =
        side === 'front' || side === 'rear'
          ? W
          : (propsRef.current.sideWidthsFeet?.[side] ?? D);
      const centreY = fitFrontOrthoCamera(
        orthoCamera,
        side === 'front' || side === 'rear' ? m : sideModelFor(m, sideW + 7),
        aspect
      );
      orthoCamera.zoom = 1;
      orthoCamera.clearViewOffset();
      orthoCamera.updateProjectionMatrix();
      let target: THREE.Vector3;
      if (side === 'left') {
        target = new THREE.Vector3(0, centreY, D / 2 + 3.5);
        orthoCamera.position.set(-14, centreY, D / 2 + 3.5);
      } else if (side === 'right') {
        target = new THREE.Vector3(W, centreY, D / 2 + 3.5);
        orthoCamera.position.set(W + 14, centreY, D / 2 + 3.5);
      } else if (side === 'rear') {
        target = new THREE.Vector3(W / 2, centreY, 0);
        orthoCamera.position.set(W / 2, centreY, -14);
      } else {
        target = new THREE.Vector3(W / 2, centreY, D);
        orthoCamera.position.set(W / 2, centreY, D + 14);
      }
      orthoCamera.lookAt(target);
      activeCameraRef.current = orthoCamera;
      controls.object = orthoCamera;
      controls.enableRotate = false;
      controls.minPolarAngle = 0;
      controls.maxPolarAngle = Math.PI;
      controls.minZoom = 0.35;
      controls.maxZoom = 8;
      controls.target.copy(target);
      controls.update();
      clearOrbitResidual(controls);
      updateHud();
      return;
    }

    activeCameraRef.current = perspectiveCamera;
    const isEyeLevel = presetId === 'corner' || presetId === 'front';
    const fovDeg = isEyeLevel ? 30 : 38; // architectural lens, level verticals
    perspectiveCamera.fov = fovDeg;
    perspectiveCamera.clearViewOffset();
    const container = containerRef.current;
    if (isEyeLevel && container && container.clientWidth > 0 && container.clientHeight > 0) {
      // Positive view-offset Y shifts the scene UP into the usable band
      // above the bottom HUD/panels; the old -0.07 pushed the GF down
      // behind them. Render Sheet has no bottom overlay: no shift.
      const shiftFrac = propsRef.current.sheetRenderMode ? 0 : 0.035;
      if (shiftFrac > 0) {
        perspectiveCamera.setViewOffset(
          container.clientWidth,
          container.clientHeight,
          0,
          Math.round(container.clientHeight * shiftFrac),
          container.clientWidth,
          container.clientHeight
        );
      }
    }
    perspectiveCamera.updateProjectionMatrix();
    controls.object = perspectiveCamera;
    controls.enableRotate = true;
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = 1.52;
    const sheetHero = Boolean(propsRef.current.sheetRenderMode) && presetId === 'corner';
    // Frame interval incl. headroom above the parapet + ground below GF.
    const frameTop = H + Math.max(4.2, H * 0.12);
    const frameH = frameTop + 3;
    const target = new THREE.Vector3(
      W / 2,
      isEyeLevel ? (frameTop - 3) / 2 : H * 0.45,
      D * 0.42
    );
    const r = 0.5 * Math.sqrt(W * W + frameH * frameH + D * D);
    const dist =
      (r / Math.sin(THREE.MathUtils.degToRad(fovDeg / 2))) *
      1.04 *
      // Sheet hero was 0.94 (tighter than fit = clipped headroom/GF).
      (sheetHero ? 1.1 : CAMERA_PRESETS[presetId].distMul);
    if (presetId === 'corner') baseDistRef.current = dist;
    // Corner/aerial look at Front + chosen side: left side from front-left,
    // right side from front-right.
    const azSign = propsRef.current.cornerSide === 'right' ? -1 : 1;
    const rearActive = propsRef.current.activeSide === 'rear';
    const az =
      (rearActive ? Math.PI : 0) +
      THREE.MathUtils.degToRad((sheetHero ? -17 : CAMERA_PRESETS[presetId].azimuth) * azSign);
    const el = THREE.MathUtils.degToRad(sheetHero ? 4 : CAMERA_PRESETS[presetId].elevation);
    perspectiveCamera.position.set(
      target.x + dist * Math.sin(az) * Math.cos(el),
      Math.max(5.5, target.y + dist * Math.sin(el)),
      target.z + dist * Math.cos(az) * Math.cos(el)
    );
    controls.target.copy(target);
    controls.update();
    clearOrbitResidual(controls);
    updateHud();
  }, [updateHud]);

  const goPreset = useCallback(
    (presetId: CameraPresetId) => {
      presetRef.current = presetId;
      setPreset(presetId);
      placeCamera(presetId);
      updateHud();
    },
    [placeCamera, updateHud]
  );

  /**
   * 2D Match is a presentation-only lighting/colour-response mode. It does
   * not touch geometry or materials, so GLB export is unchanged and Render
   * mode (which builds its own lights/environment) is unaffected. Turning it
   * off restores the standard look exactly.
   */
  const applyPresentationMode = useCallback((enabled: boolean) => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const sun = sunRef.current;
    const hemisphere = hemisphereRef.current;
    const fill = fillRef.current;
    const skyMaterial = skyMaterialRef.current;
    if (!renderer || !scene || !sun || !hemisphere || !fill || !skyMaterial) {
      return;
    }
    if (enabled) {
      // Neutral white light, no ACES shift and a much weaker environment:
      // front faces receive enough neutral irradiance to offset the
      // near-white procedural texture multiplier, so their rendered
      // colour stays close to the exact 2D hex while sun shadows and depth
      // remain readable. Glass materials are untouched (flat, no env).
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.toneMappingExposure = 1;
      // HDRI sky is dimmer than RoomEnvironment boxes, so it runs hotter.
      scene.environmentIntensity = hdriEffectiveRef.current ? 0.4 : 0.32;
      if (scene.background instanceof THREE.Color) {
        scene.background.set('#E9EEF3');
      }
      sun.color.set('#FFFFFF');
      sun.intensity = 1.9;
      hemisphere.color.set('#FFFFFF');
      hemisphere.groundColor.set('#FFFFFF');
      hemisphere.intensity = 0.6;
      fill.color.set('#FFFFFF');
      fill.intensity = 0.32;
      if (cloudsRef.current) cloudsRef.current.visible = false;
      skyMaterial.uniforms.top.value.set('#AFC9DE');
      skyMaterial.uniforms.mid.value.set('#D7E4EF');
      skyMaterial.uniforms.bot.value.set('#F2F5F8');
    } else {
      // Premium grade (v14.18): AgX keeps saturated stone/wood/terracotta
      // instead of ACES-washed pastel; warm raking sun, low ambient so
      // recesses and slab undersides hold real shadow depth.
      renderer.toneMapping = THREE.AgXToneMapping;
      renderer.toneMappingExposure = 1.02;
      scene.environmentIntensity = hdriEffectiveRef.current ? 0.55 : 0.28;
      if (scene.background instanceof THREE.Color) {
        scene.background.set('#CFE0EE');
      }
      // Balanced daylight: warm sun that never clips cream plaster +
      // cool-sky/warm-earth hemisphere so shadows read deep, not black.
      sun.color.set('#FFF1DA');
      sun.intensity = 3.1;
      sun.shadow.bias = -0.0003;
      sun.shadow.normalBias = 0.025;
      sun.shadow.radius = 2.6;
      hemisphere.color.set('#C9E1F8');
      hemisphere.groundColor.set('#8D7E69');
      hemisphere.intensity = 0.78;
      fill.color.set('#DCEAF8');
      fill.intensity = 0.36;
      if (groundBounceRef.current) groundBounceRef.current.intensity = 0.08;
      if (cloudsRef.current) cloudsRef.current.visible = true;
      skyMaterial.uniforms.top.value.set('#2F6FAE');
      skyMaterial.uniforms.mid.value.set('#6FA8D8');
      skyMaterial.uniforms.bot.value.set('#B9D2E6');
    }
  }, []);


  // Ortho Render Sheet sync: Photoreal keeps full PBR/PMREM/PCF/bounce;
  // Clay uses the studio clay controller. Camera/side changes reframe live.
  useEffect(() => {
    if (!sheetRenderMode) return;
    setStudioMode(sheetRenderMode === 'clay' ? 'sketchup-clay' : 'standard');
    if ((sheetRenderMode === 'photoreal' || sheetRenderMode === 'pathtraced')) applyPresentationMode(false);
    const go = () => goPreset(sheetCamera === 'hero' ? 'corner' : 'ortho');
    const t = window.setTimeout(go, 30);
    const t2 = window.setTimeout(go, 750);
    return () => { window.clearTimeout(t); window.clearTimeout(t2); };
  }, [sheetRenderMode, sheetCamera, activeSide, goPreset, applyPresentationMode]);

  useEffect(() => {
    if (sheetRenderMode !== 'pathtraced') {
      setSheetPathReady(false);
      return;
    }
    setSheetPathReady(false);
    const t = window.setTimeout(() => setSheetPathReady(true), 1200);
    return () => window.clearTimeout(t);
  }, [sheetRenderMode, sheetCamera, activeSide]);
  useEffect(() => {
    if (sheetRenderMode === 'pathtraced') {
      renderModeOpenRef.current = sheetPathReady;
      return () => {
        renderModeOpenRef.current = false;
      };
    }
  }, [sheetRenderMode, sheetPathReady]);

  // Render Sheet per-side filtering (v16.1): Ortho Elevation shows ONLY the
  // selected side — other elevations, setting compound/street/trees and
  // billboards are hidden so nothing leaks/floats; a ground line grounds
  // the sheet. Hero keeps the full corner scene (clay hides faceted trees).
  useEffect(() => {
    const apply = () => {
      const content = contentRef.current; const scene = sceneRef.current;
      if (!content || !scene) return;
      const sideGroup: Record<string,string> = { front:'Front_Elevation', rear:'Rear_Elevation', left:'Left_Side_Elevation', right:'Right_Side_Elevation' };
      const orthoSheet = Boolean(sheetRenderMode) && sheetCamera === 'ortho';
      content.traverse((o) => {
        if (Object.values(sideGroup).includes(o.name)) o.visible = !orthoSheet || o.name === sideGroup[activeSide];
        if (['Compound_Wall','Gate','Trees','Planters','Site_PlotOutline'].includes(o.name)) o.visible = !orthoSheet && !(sheetRenderMode === 'clay' && o.name === 'Trees');
      });
      const veg = scene.getObjectByName('SheetVegetationBillboards');
      if (veg) veg.visible = (sheetRenderMode === 'photoreal' || sheetRenderMode === 'pathtraced') && (!orthoSheet || activeSide === 'front');
      // Rendered-look backdrop (photoreal ortho): sky, distant compound
      // wall, hedge, lawn, pavement, road — elevation bands like a render.
      let bd = scene.getObjectByName('SheetBackdrop') as THREE.Group | undefined;
      if (orthoSheet && (sheetRenderMode === 'photoreal' || sheetRenderMode === 'pathtraced') && !bd) {
        const m2 = propsRef.current.model; const W2 = m2.plotWidthInches * IN;
        const D2 = buildingDepthFt(W2, propsRef.current.sideWidthsFeet, propsRef.current.cornerSide);
        bd = new THREE.Group(); bd.name = 'SheetBackdrop';
        const band = (y: number, hgt: number, color: string, z: number, rough = 0.95) => {
          const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W2 + 90, hgt), new THREE.MeshStandardMaterial({ color, roughness: rough }));
          mesh.position.set(W2 / 2, y + hgt / 2, z); mesh.receiveShadow = true; bd!.add(mesh); return mesh;
        };
        // sky gradient canvas
        const sc = document.createElement('canvas'); sc.width = 16; sc.height = 256;
        const sg = sc.getContext('2d')!.createLinearGradient(0, 0, 0, 256);
        sg.addColorStop(0, '#2F7CD2'); sg.addColorStop(0.5, '#6FADE6'); sg.addColorStop(1, '#CDE7F8');
        const sctx = sc.getContext('2d')!; sctx.fillStyle = sg; sctx.fillRect(0, 0, 16, 256);
        const skyTex = new THREE.CanvasTexture(sc); skyTex.colorSpace = THREE.SRGBColorSpace;
        const sky = new THREE.Mesh(new THREE.PlaneGeometry(W2 + 110, 70), new THREE.MeshBasicMaterial({ map: skyTex, fog: false }));
        sky.position.set(W2 / 2, 17, -14); bd.add(sky);
        band(0, 5.2, '#CFC9BC', -9);            // distant compound wall
        band(5.2, 0.35, '#B9B2A2', -9);         // wall coping
        band(0, 2.1, '#2F5C2A', -7.5);          // hedge
        band(-0.9, 0.9, '#6FA653', D2 + 7);     // lawn strip
        band(-1.7, 0.8, '#C9C2B2', D2 + 8);     // pavement
        band(-4.6, 2.9, '#3C424B', D2 + 9, 0.98); // road
        band(-3.25, 0.14, '#E8E2D2', D2 + 9.1); // road line
        band(1.95, 0.3, '#477A3E', -7.4);       // hedge sunlit top
        for (let jx = -30; jx < W2 + 30; jx += 4) { const jm = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.8), new THREE.MeshBasicMaterial({ color: '#9A927E' })); jm.position.set(jx, -1.3, D2 + 8.1); bd!.add(jm); }
        scene.add(bd);
      }
      if (bd) bd.visible = orthoSheet && (sheetRenderMode === 'photoreal' || sheetRenderMode === 'pathtraced') && activeSide === 'front';
      let gl = scene.getObjectByName('SheetGroundLine') as THREE.Mesh | undefined;
      if (orthoSheet) {
        const m = propsRef.current.model; const W = m.plotWidthInches * IN;
        const D = buildingDepthFt(W, propsRef.current.sideWidthsFeet, propsRef.current.cornerSide);
        const span = activeSide === 'left' || activeSide === 'right' ? D : W;
        if (!gl) {
          gl = new THREE.Mesh(new THREE.BoxGeometry(1, 0.14, 0.14), new THREE.MeshBasicMaterial({ color: sheetRenderMode === 'clay' ? '#3A4048' : '#5B5348' }));
          gl.name = 'SheetGroundLine'; scene.add(gl);
        }
        (gl.material as THREE.MeshBasicMaterial).color.set(sheetRenderMode === 'clay' ? '#3A4048' : '#5B5348');
        gl.scale.set(span + 14, 1, 1);
        gl.rotation.y = activeSide === 'left' || activeSide === 'right' ? Math.PI / 2 : 0;
        if (activeSide === 'left') gl.position.set(-2.4, 0.02, D / 2);
        else if (activeSide === 'right') gl.position.set(W + 2.4, 0.02, D / 2);
        else if (activeSide === 'rear') gl.position.set(W / 2, 0.02, -2.4);
        else gl.position.set(W / 2, 0.02, D + 2.4);
        gl.visible = true;
      } else if (gl) gl.visible = false;
      markShadowsDirty();
    };
    apply();
    const raf = requestAnimationFrame(apply);
    return () => cancelAnimationFrame(raf);
  }, [sheetRenderMode, sheetCamera, activeSide, elements, model]);

  /**
   * Exact Colour: flat unlit materials in the exact 2D hex. No lighting,
   * no shadows, no tone mapping, no fog, no texture multiplier — a solid
   * element renders pixel-identical to its 2D hex (sRGB output). Default
   * ON in Front Ortho; the Exact Colour toggle forces it in any view.
   * Realistic Corner/Render/GLB always use the original PBR materials.
   */
  const exactMode = !sheetRenderMode && (preset === 'ortho' || match2d);
  // AO depth runs in Photoreal/Clay sheet + Premium/Clay preview. Exact
  // Colour (pixel-identical 2D hex), SketchUp Look and Hand-Rendered
  // keep their established flat look, so AO suspends there and resumes
  // when returning — the toggle state itself is preserved.
  const aoEffective =
    (aoEnabled ?? aoOn) &&
    sheetRenderMode !== 'pathtraced' &&
    !exactMode &&
    !sketchUpLook &&
    studioMode !== 'hand-rendered-3d';
  aoEffectiveRef.current = aoEffective;
  const exactModeRef = useRef(false);
  exactModeRef.current = exactMode;
  const applyExactColour = useCallback((enabled: boolean) => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const content = contentRef.current;
    if (!renderer || !scene || !content) return;
    if (enabled) {
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.toneMappingExposure = 1;
      scene.environmentIntensity = 0;
      if (scene.background instanceof THREE.Color) scene.background.set('#E9EEF3');
      const skyMaterial = skyMaterialRef.current;
      if (skyMaterial) {
        if (cloudsRef.current) cloudsRef.current.visible = false;
        skyMaterial.uniforms.top.value.set('#C7D6E4');
        skyMaterial.uniforms.mid.value.set('#E3EBF2');
        skyMaterial.uniforms.bot.value.set('#F2F5F8');
      }
      const cache = new Map<string, THREE.Material>();
      const toBasic = (m: THREE.Material): THREE.Material => {
        if (!(m instanceof THREE.MeshStandardMaterial)) {
          // Stage 10 fenestra shader: Exact Ortho = flat 2D pane hex.
          if (m.userData.__fenestra) {
            return new THREE.MeshBasicMaterial({
              color: new THREE.Color('#B9CFE2'),
              side: THREE.DoubleSide,
              fog: false,
            });
          }
          return m;
        }
        const hit = cache.get(m.uuid + String(m.userData.__exactHex ?? ''));
        if (hit) return hit;
        const isLeafCard = Boolean(m.userData.__leafCard && m.map);
        const basic = new THREE.MeshBasicMaterial({
          // Leaf cards keep their alpha texture (silhouette), tinted flat.
          color: isLeafCard
            ? new THREE.Color('#FFFFFF')
            : m.userData.__exactHex ? new THREE.Color(m.userData.__exactHex as string) : m.color.clone(),
          map: isLeafCard ? m.map : null,
          alphaTest: isLeafCard ? m.alphaTest : 0,
          transparent: m.transparent,
          opacity: (m.userData.__exactOpacity as number | undefined) ?? m.opacity,
          side: m.side,
          fog: false,
          depthWrite: m.transparent ? m.depthWrite : true,
        });
        cache.set(m.uuid + String(m.userData.__exactHex ?? ''), basic);
        return basic;
      };
      content.traverse((obj) => {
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
      exactAppliedRef.current = true;
    } else {
      content.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || mesh.userData.__exactOriginal === undefined) return;
        const basic = mesh.material as THREE.Material | THREE.Material[];
        mesh.material = mesh.userData.__exactOriginal as THREE.Material | THREE.Material[];
        const shadow = mesh.userData.__exactShadow as [boolean, boolean] | undefined;
        if (shadow) { mesh.castShadow = shadow[0]; mesh.receiveShadow = shadow[1]; }
        delete mesh.userData.__exactOriginal;
        delete mesh.userData.__exactShadow;
        (Array.isArray(basic) ? basic : [basic]).forEach((b) => {
          if (b instanceof THREE.MeshBasicMaterial) b.dispose();
        });
      });
      exactAppliedRef.current = false;
      applyPresentationMode(false);
    }
    markShadowsDirty();
  }, [applyPresentationMode, markShadowsDirty]);


  /**
   * SketchUp Look (Zeeshan, 2026-12-13): presentation toggle that makes
   * the 3D view read like a SketchUp model — crisp dark edge lines on
   * hard geometry edges, flat face shading with distinct sun/shade
   * faces, crisp shadows, pale blue-grey sky, red/green/blue axes,
   * ground grid, overall W/H dimensions, and click-to-select named
   * element groups (blue bounding box, like SketchUp group selection).
   * Styles mirror SketchUp: Shaded with Textures / Shaded / Hidden
   * Line / Monochrome (white front, blue-grey back faces).
   * Default realistic bright daylight is untouched when off; 2D
   * drag-and-drop workflow is unchanged. This is look + selection
   * only — SketchUp inference/push-pull editing is a later phase.
   */
  const clearSuOverlay = useCallback(() => {
    const scene = sceneRef.current;
    if (suOverlayRef.current) {
      scene?.remove(suOverlayRef.current);
      suOverlayRef.current.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material as THREE.Material | undefined;
        if (mat) {
          const sm = mat as THREE.SpriteMaterial;
          if (sm.map) sm.map.dispose();
          mat.dispose();
        }
      });
      suOverlayRef.current = null;
    }
    if (suSelectionRef.current) {
      scene?.remove(suSelectionRef.current);
      suSelectionRef.current.geometry.dispose();
      (suSelectionRef.current.material as THREE.Material).dispose();
      suSelectionRef.current = null;
    }
  }, []);

  const restoreSuMaterials = useCallback(() => {
    const content = contentRef.current;
    if (!content) return;
    content.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.__suOriginal === undefined) return;
      const su = mesh.material as THREE.Material | THREE.Material[];
      mesh.material = mesh.userData.__suOriginal as THREE.Material | THREE.Material[];
      const shadow = mesh.userData.__suShadow as [boolean, boolean] | undefined;
      if (shadow) { mesh.castShadow = shadow[0]; mesh.receiveShadow = shadow[1]; }
      delete mesh.userData.__suOriginal;
      delete mesh.userData.__suShadow;
      (Array.isArray(su) ? su : [su]).forEach((m) => m.dispose());
    });
  }, []);

  const applySketchUpLook = useCallback((enabled: boolean) => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const content = contentRef.current;
    const sun = sunRef.current;
    const hemisphere = hemisphereRef.current;
    const fill = fillRef.current;
    const skyMaterial = skyMaterialRef.current;
    const controls = controlsRef.current;
    if (!renderer || !scene || !content || !sun || !hemisphere || !fill || !skyMaterial) return;
    const style = suStyleRef.current;
    const suT0 = performance.now();
    const suPhase = (n: string) => { (window as unknown as { __suStatus?: string }).__suStatus = `${n}:${Math.round(performance.now() - suT0)}ms`; };
    suPhase('start');
    if (!enabled) {
      restoreSuMaterials();
      clearSuOverlay();
      setSelectedGroup(null);
      suAppliedRef.current = false;
      sun.shadow.radius = 4;
      sun.shadow.map?.dispose(); sun.shadow.map = null;
      { const t = detectDeviceTier(); const sm = t === 'desktop' ? 4096 : t === 'tablet' ? 2048 : 1024; sun.shadow.mapSize.set(sm, sm); }
      markShadowsDirty();
      if (controls) {
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.zoomToCursor = false;
      }
      applyPresentationMode(false);
      return;
    }
    if (exactAppliedRef.current) applyExactColour(false);
    restoreSuMaterials();
    clearSuOverlay();

    // SketchUp-style light: white sun, flat faces, crisp shadows.
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1;
    scene.environmentIntensity = 0.08;
    if (scene.background instanceof THREE.Color) scene.background.set('#D7E6F2');
    if (cloudsRef.current) cloudsRef.current.visible = false;
    skyMaterial.uniforms.top.value.set('#6FA8DC');
    skyMaterial.uniforms.mid.value.set('#C7DDF2');
    skyMaterial.uniforms.bot.value.set('#FFFFFF');
    sun.color.set('#FFFFFF');
    sun.intensity = 2.3;
    sun.shadow.radius = 1;
    sun.shadow.map?.dispose(); sun.shadow.map = null;
    sun.shadow.mapSize.set(2048, 2048);
    markShadowsDirty();
    hemisphere.color.set('#FFFFFF');
    hemisphere.groundColor.set('#B8B2A4');
    hemisphere.intensity = 0.85;
    fill.color.set('#FFFFFF');
    fill.intensity = 0.12;
    if (controls) {
      // SketchUp orbit feel: immediate, no inertia, zoom to cursor.
      controls.enableDamping = false;
      controls.zoomToCursor = true;
      controls.rotateSpeed = 0.9;
      controls.panSpeed = 0.9;
    }

    const cache = new Map<string, THREE.Material>();
    const toSu = (m: THREE.Material): THREE.Material => {
      if (!(m instanceof THREE.MeshStandardMaterial)) {
        // Stage 10 fenestra: plain SketchUp glass pane.
        if (m.userData.__fenestra) {
          return new THREE.MeshStandardMaterial({
            color: style === 'hidden' || style === 'mono' ? '#FFFFFF' : '#B9CFE2',
            roughness: 1, metalness: 0, flatShading: true,
            side: THREE.DoubleSide, envMapIntensity: 0,
            polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
          });
        }
        return m;
      }
      const key = m.uuid + style;
      const hit = cache.get(key);
      if (hit) return hit;
      const su = new THREE.MeshStandardMaterial({
        color:
          style === 'hidden' || style === 'mono'
            ? new THREE.Color('#FFFFFF')
            : m.color.clone(),
        // Leaf cards keep alpha map in every style (else green rectangles).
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
    suPhase('materials');
    content.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.userData.__suOriginal === undefined) {
        mesh.userData.__suOriginal = mesh.material;
        mesh.userData.__suShadow = [mesh.castShadow, mesh.receiveShadow];
      }
      const original = mesh.userData.__suOriginal as THREE.Material | THREE.Material[];
      mesh.material = Array.isArray(original) ? original.map(toSu) : toSu(original);
      if (mesh.name === 'SiteGround' && style !== 'hidden' && style !== 'mono') {
        (mesh.material as THREE.MeshStandardMaterial).color.set('#B9BDB9');
      }
      if (style === 'hidden') { mesh.castShadow = false; mesh.receiveShadow = false; }
    });

    // Overlay: hard edges, axes, grid, dimensions, mono back faces.
    const overlay = new THREE.Group();
    overlay.name = 'SketchUpLookOverlay';
    const edgeMat = new THREE.LineBasicMaterial({
      color: style === 'hidden' ? '#111111' : '#2B2B2B',
      transparent: true,
      opacity: 0.9,
    });
    const backMat = new THREE.MeshStandardMaterial({
      color: '#8093B8', roughness: 1, metalness: 0,
      flatShading: true, side: THREE.BackSide, envMapIntensity: 0,
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    });
    suPhase('edges');
    content.updateMatrixWorld(true);
    // Merge all hard edges into ONE LineSegments (one draw call) so
    // SketchUp Look stays fast even on integrated graphics.
    const edgeGeos: THREE.BufferGeometry[] = [];
    const backGeos: THREE.BufferGeometry[] = [];
    const edgeCache = new Map<string, THREE.EdgesGeometry>();
    content.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || mesh.name === 'SiteGround' || !mesh.geometry) return;
      const orig = (mesh.userData.__suOriginal ?? mesh.material) as THREE.Material | THREE.Material[];
      const isLeafCard = Array.isArray(orig) ? orig.some((mm) => Boolean(mm.userData?.__leafCard)) : Boolean(orig?.userData?.__leafCard);
      if (isLeafCard) return;
      let baseEdge = edgeCache.get(mesh.geometry.uuid);
      if (!baseEdge) {
        try { baseEdge = new THREE.EdgesGeometry(mesh.geometry as THREE.BufferGeometry, 25); edgeCache.set(mesh.geometry.uuid, baseEdge); }
        catch { baseEdge = undefined; }
      }
      for (const world of meshWorldMatrices(mesh)) {
        if (baseEdge && baseEdge.attributes.position.count > 0) {
          const eg = baseEdge.clone(); eg.applyMatrix4(world); edgeGeos.push(eg);
        }
        if (style === 'mono') {
          const bg = (mesh.geometry as THREE.BufferGeometry).clone();
          bg.applyMatrix4(world); backGeos.push(bg);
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

    const m = propsRef.current.model;
    const W = m.plotWidthInches * IN;
    const H = m.totalHeightInches * IN;
    const D = buildingDepthFt(W, propsRef.current.sideWidthsFeet, propsRef.current.cornerSide);
    // Ground grid (5 ft squares) + SketchUp axes at plot corner.
    const gridSize = Math.ceil((Math.max(W, D) + 48) / 5) * 5;
    const grid = new THREE.GridHelper(gridSize, gridSize / 5, 0x9db3c8, 0xc3d2e0);
    grid.position.set(W / 2, 0.04, D / 2 + 8);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.35;
    overlay.add(grid);
    const axisOrigin = new THREE.Vector3(0, 0.06, D);
    const axis = (to: THREE.Vector3, color: string) => {
      const g = new THREE.BufferGeometry().setFromPoints([axisOrigin, to]);
      overlay.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color })));
    };
    axis(new THREE.Vector3(W + 4, 0.06, D), '#D32F2F'); // red X
    axis(new THREE.Vector3(0, 0.06, D + 16), '#2E9E4F'); // green depth
    axis(new THREE.Vector3(0, H + 3, D), '#2456C8'); // blue up

    // Overall dimensions with labels (width in front, height at side).
    const dimMat = new THREE.LineBasicMaterial({ color: '#333333' });
    const dimLine = (pts: THREE.Vector3[]) =>
      overlay.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), dimMat));
    const dz = D + 5;
    dimLine([new THREE.Vector3(0, 0.15, dz), new THREE.Vector3(W, 0.15, dz)]);
    dimLine([new THREE.Vector3(0, 0.15, dz - 1), new THREE.Vector3(0, 0.15, dz + 1)]);
    dimLine([new THREE.Vector3(W, 0.15, dz - 1), new THREE.Vector3(W, 0.15, dz + 1)]);
    dimLine([new THREE.Vector3(-3, 0, dz), new THREE.Vector3(-3, H, dz)]);
    dimLine([new THREE.Vector3(-4, 0, dz), new THREE.Vector3(-2, 0, dz)]);
    dimLine([new THREE.Vector3(-4, H, dz), new THREE.Vector3(-2, H, dz)]);
    const label = (text: string, pos: THREE.Vector3) => {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 128;
      const x = c.getContext('2d');
      if (!x) return;
      x.fillStyle = 'rgba(255,255,255,0.92)';
      x.beginPath(); x.roundRect(56, 24, 400, 80, 18); x.fill();
      x.strokeStyle = '#333333'; x.lineWidth = 3; x.stroke();
      x.fillStyle = '#222222';
      x.font = '600 44px system-ui, sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(text, 256, 66);
      const tex = new THREE.CanvasTexture(c);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
      spr.position.copy(pos);
      spr.scale.set(6.5, 1.625, 1);
      spr.renderOrder = 20;
      overlay.add(spr);
    };
    label(`${formatFeetToFeetInches(m.plotWidthFeet)} W`, new THREE.Vector3(W / 2, 1.6, dz));
    label(`${formatInches(m.totalHeightInches)} H`, new THREE.Vector3(-5.5, H / 2, dz));

    suPhase('overlay-done');
    scene.add(overlay);
    suOverlayRef.current = overlay;
    suAppliedRef.current = true;
  }, [applyExactColour, applyPresentationMode, clearSuOverlay, restoreSuMaterials]);

  /**
   * Stage 9 HDRI environment: swap scene.environment between the own
   * procedural sky HDRI and the previous RoomEnvironment, with the
   * intensity the current look expects. scene.background / sky dome /
   * fog colours are never touched here (background unchanged rule).
   * Studio clay/hand-rendered own their intensity, so only the texture
   * swaps there; Exact Colour / SketchUp keep their flat reads.
   */
  const applyEnvironment = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const hdri = hdriEffectiveRef.current;
    const tex = hdri ? hdriEnvTexRef.current : roomEnvTexRef.current;
    if (tex) scene.environment = tex;
    if (studioModeRef.current === 'standard') {
      scene.environmentIntensity = exactModeRef.current
        ? 0
        : sketchUpLookRef.current
          ? 0.08
          : match2dRef.current
            ? hdri
              ? 0.4
              : 0.32
            : hdri
              ? 0.85
              : 0.2;
    }
    const host = containerRef.current;
    if (host) {
      host.dataset.hdri = hdri ? 'on' : 'off';
      host.dataset.envIntensity = scene.environmentIntensity.toFixed(2);
    }
  }, []);

  /** Bake a fresh HDRI for a sun direction and PMREM it into the scene. */
  const bakeHdriEnvironment = useCallback(
    (
      sunDirection: { x: number; y: number; z: number },
      lightingMode: 'day' | 'golden-hour' | 'dusk' = 'day'
    ) => {
      const pmrem = pmremRef.current;
      const scene = sceneRef.current;
      if (!pmrem || !scene) return;
      const small =
        Math.min(window.innerWidth, window.innerHeight) < 700 ||
        window.matchMedia?.('(pointer: coarse)').matches === true;
      const { texture, stats } = createArchHdriEquirectTexture({
        sunDirection,
        width: small ? 512 : 1024,
        lightingMode,
      });
      const envTex = pmrem.fromEquirectangular(texture).texture;
      texture.dispose();
      const old = hdriEnvTexRef.current;
      hdriEnvTexRef.current = envTex;
      hdriSunDirRef.current = { ...sunDirection };
      hdriLightingModeRef.current = lightingMode;
      if (hdriEffectiveRef.current) scene.environment = envTex;
      if (old && old !== envTex) old.dispose();
      const host = containerRef.current;
      if (host) {
        host.dataset.hdriWidth = String(stats.width);
        host.dataset.hdriPeak = stats.peak.toFixed(1);
        host.dataset.hdriMean = stats.mean.toFixed(3);
        host.dataset.hdriSun = [sunDirection.x, sunDirection.y, sunDirection.z]
          .map((v) => v.toFixed(3))
          .join(',');
      }
    },
    []
  );

  // --- Mount: renderer, scene, sky, lights, environment, controls ---------
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true, // needed for the 4K PNG capture
      powerPreference: 'high-performance',
    });
    // Stage 3 QA: accumulate draw calls across shadow + main (+ AO passes)
    // per frame; the render loop resets and publishes the total.
    renderer.info.autoReset = false;
    // Realism first (Zeeshan 2026-12-13): full device pixel ratio up to 2.5
    // on desktop; phones keep a usable fallback.
    const deviceTier = detectDeviceTier();
    const smallScreen = deviceTier === 'phone';
    const dprCap = deviceTier === 'desktop' ? 2.5 : 1.5;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap; // r187: PCFSoft deprecated (warning)
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#CFE0EE');
    scene.fog = null; // v17.61: no fog (Zeeshan)
    sceneRef.current = scene;

    // Gradient sky dome.
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(430, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color('#3E7CB8') },
          mid: { value: new THREE.Color('#8FB8DC') },
          bot: { value: new THREE.Color('#E3EAD9') },
        },
        vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
          void main(){ float h = normalize(vP).y;
            vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.65, h)) : mix(bot, mid, smoothstep(-0.08, 0.12, h));
            gl_FragColor = vec4(c, 1.0); }`,
      })
    );
    scene.add(sky);
    skyMaterialRef.current = sky.material as THREE.ShaderMaterial;

    // Procedural soft clouds (scene dressing only — never in content,
    // exports or Exact/SketchUp modes; toggled with the sky grade).
    const cloudCanvas = document.createElement('canvas');
    cloudCanvas.width = 256; cloudCanvas.height = 128;
    const cctx = cloudCanvas.getContext('2d');
    if (cctx) {
      const crnd = mulberry(4242);
      for (let i = 0; i < 26; i++) {
        const cxp = 34 + crnd() * 188;
        const cyp = 52 + crnd() * 30;
        const r = 16 + crnd() * 30;
        const grad = cctx.createRadialGradient(cxp, cyp, 0, cxp, cyp, r);
        grad.addColorStop(0, 'rgba(255,255,255,0.55)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        cctx.fillStyle = grad;
        cctx.beginPath(); cctx.arc(cxp, cyp, r, 0, Math.PI * 2); cctx.fill();
      }
    }
    const cloudTex = new THREE.CanvasTexture(cloudCanvas);
    const clouds = new THREE.Group();
    clouds.name = 'PremiumClouds';
    const cloudRnd = mulberry(777);
    for (let i = 0; i < 16; i++) {
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: cloudTex, transparent: true, opacity: 0.5 + cloudRnd() * 0.3,
        depthWrite: false, fog: false,
      }));
      const ang = cloudRnd() * Math.PI * 2;
      const rad = 300 + cloudRnd() * 90;
      spr.position.set(Math.cos(ang) * rad, 95 + cloudRnd() * 110, Math.sin(ang) * rad);
      const sc = 90 + cloudRnd() * 110;
      spr.scale.set(sc, sc * 0.42, 1);
      clouds.add(spr);
    }
    scene.add(clouds);
    cloudsRef.current = clouds;

    // Photoreal sheet vegetation billboards: procedural alpha foliage
    // (palm + broadleaf) flanking the building. Scene dressing only —
    // never in content/GLB/SKP, hidden outside Photoreal sheet mode.
    if (propsRef.current.sheetRenderMode === 'photoreal' || propsRef.current.sheetRenderMode === 'pathtraced') {
      const makeFoliageTexture = (palm: boolean) => {
        const c = document.createElement('canvas'); c.width = 512; c.height = 768;
        const x = c.getContext('2d')!;
        const rnd = mulberry(palm ? 9182 : 5511);
        // trunk
        x.strokeStyle = palm ? '#6B5138' : '#4A3A2A'; x.lineCap = 'round';
        x.lineWidth = palm ? 9 : 13;
        x.beginPath(); x.moveTo(256, 768);
        x.quadraticCurveTo(palm ? 286 : 244, 520, 256, palm ? 250 : 390); x.stroke();
        x.lineWidth = 2; x.strokeStyle = 'rgba(40,28,18,0.28)';
        for (let i = 0; i < 12; i++) { const y = 740 - i * 40; x.beginPath(); x.moveTo(248, y); x.lineTo(266, y - 7); x.stroke(); }
        const leaf = (cx: number, cy: number, len: number, ang: number, w: number, col: string) => {
          x.save(); x.translate(cx, cy); x.rotate(ang); x.fillStyle = col;
          x.beginPath(); x.moveTo(0, 0);
          x.quadraticCurveTo(len * 0.55, -w, len, 0);
          x.quadraticCurveTo(len * 0.55, w, 0, 0); x.fill(); x.restore();
        };
        const greens = ['#24482A', '#2F5C33', '#3C6E3E', '#4E7F4A', '#638F58', '#1C3A22'];
        if (palm) {
          for (let f = 0; f < 17; f++) {
            const baseAng = -Math.PI * (0.08 + 0.84 * (f / 16));
            for (let i = 0; i < 26; i++) {
              const t = i / 25;
              const px = 256 + Math.cos(baseAng) * 205 * t;
              const py = 248 + Math.sin(baseAng) * 150 * t + 118 * t * t;
              leaf(px, py, 58 - t * 22, baseAng + 0.75 + rnd() * 0.35, 5.5, greens[(rnd() * greens.length) | 0]);
              leaf(px, py, 52 - t * 20, baseAng - 0.75 - rnd() * 0.35, 5, greens[(rnd() * greens.length) | 0]);
            }
          }
        } else {
          // branches
          x.strokeStyle = '#423222'; x.lineWidth = 9;
          for (const [ex, ey] of [[130, 250], [190, 190], [320, 180], [390, 260], [256, 150]] as const) {
            x.beginPath(); x.moveTo(256, 430); x.quadraticCurveTo((256 + ex) / 2, (430 + ey) / 2 - 30, ex, ey); x.stroke();
          }
          for (let i = 0; i < 2600; i++) {
            const a = rnd() * Math.PI * 2, r = Math.pow(rnd(), 0.55);
            const cx = 256 + Math.cos(a) * 205 * r, cy = 255 + Math.sin(a) * 165 * r;
            leaf(cx, cy, 20 + rnd() * 30, rnd() * Math.PI * 2, 6 + rnd() * 7, greens[(rnd() * greens.length) | 0]);
          }
          // sunlit rim
          for (let i = 0; i < 500; i++) {
            const a = -2.4 + rnd() * 1.7, r = 0.72 + rnd() * 0.28;
            leaf(256 + Math.cos(a) * 205 * r, 255 + Math.sin(a) * 165 * r, 18 + rnd() * 22, rnd() * 6.28, 5, '#8FBC6E');
          }
        }
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
        return tex;
      };
      const veg = new THREE.Group(); veg.name = 'SheetVegetationBillboards';
      const Wv = propsRef.current.model.plotWidthInches * IN;
      const Dv = buildingDepthFt(Wv, propsRef.current.sideWidthsFeet, propsRef.current.cornerSide);
      const palmTex = makeFoliageTexture(true), treeTex = makeFoliageTexture(false);
      const addVeg = (tex: THREE.Texture, px: number, pz: number, h: number, flip = false) => {
        const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.08, depthWrite: false }));
        spr.position.set(px, h / 2 - 0.4, pz); spr.scale.set((flip ? -1 : 1) * h * 0.67, h, 1);
        spr.renderOrder = 2; veg.add(spr);
      };
      const off = Math.min(5.2, Math.max(3.4, Wv * 0.2));
      addVeg(palmTex, -off, Dv + 5, 16.5);
      addVeg(treeTex, -off - 4.6, Dv + 6, 11.5);
      addVeg(palmTex, Wv + off, Dv + 5, 15.5, true);
      addVeg(treeTex, Wv + off + 4.6, Dv + 6, 11, true);
      scene.add(veg);
    }

    // Environment lighting. Stage 9: own procedural HDRI sky (sun disc on
    // the real-sun direction) is the default environment so glass/metal
    // reflect sky/clouds/horizon; RoomEnvironment stays as the HDRI-off
    // fallback. Environment only — background/dome colours unchanged.
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmremRef.current = pmrem;
    const roomEnvTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    roomEnvTexRef.current = roomEnvTex;
    const initialSunForEnv = readStoredSunSettings();
    const envSunDir = initialSunForEnv.realSunEnabled
      ? realSunShadow(initialSunForEnv).sunVector
      : (() => {
          const len = Math.hypot(80, 52, 36);
          return { x: 80 / len, y: 52 / len, z: 36 / len };
        })();
    bakeHdriEnvironment(envSunDir);
    scene.environment = hdriEffectiveRef.current
      ? (hdriEnvTexRef.current ?? roomEnvTex)
      : roomEnvTex;
    scene.environmentIntensity = hdriEffectiveRef.current ? 0.55 : 0.28;
    if (containerRef.current) {
      containerRef.current.dataset.hdri = hdriEffectiveRef.current ? 'on' : 'off';
      containerRef.current.dataset.envIntensity =
        scene.environmentIntensity.toFixed(2);
    }

    // Sun with soft shadows.
    const m0 = propsRef.current.model;
    const W0 = m0.plotWidthInches * IN;
    const D0 = buildingDepthFt(W0, propsRef.current.sideWidthsFeet, propsRef.current.cornerSide);
    const cx = W0 / 2;
    const cz = D0 / 2;
    const sun = new THREE.DirectionalLight(0xfff1da, 3.1);
    // Real-sun placement (Hyderabad default) from the shared settings;
    // legacy low warm front-right sun when real-sun mode is off.
    const initialSun = readStoredSunSettings();
    if (initialSun.realSunEnabled) {
      const real = realSunShadow(initialSun);
      const H0 = m0.totalHeightInches * IN;
      sun.position.set(
        cx + real.sunVector.x * 150,
        Math.max(6, H0 * 0.42 + real.sunVector.y * 150),
        cz + real.sunVector.z * 150
      );
      sun.target.position.set(cx, H0 * 0.42, cz);
      const host = containerRef.current;
      if (host) {
        host.dataset.sunAzimuth = real.azimuthDeg.toFixed(1);
        host.dataset.sunAltitude = real.altitudeDeg.toFixed(1);
        host.dataset.sunPosition = sun.position.toArray().map((v) => v.toFixed(1)).join(',');
      }
    } else {
      sun.position.set(cx + 80, 64, cz + 36);
      sun.target.position.set(cx, 12, cz);
    }
    sun.castShadow = true;
    sun.shadow.mapSize.set(deviceTier === 'desktop' ? 4096 : deviceTier === 'tablet' ? 2048 : 1024, deviceTier === 'desktop' ? 4096 : deviceTier === 'tablet' ? 2048 : 1024);
    fitSunShadowFrustum(sun);
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 2.6; // defined contact shadows, soft edge
    scene.add(sun);
    scene.add(sun.target);
    sunRef.current = sun;

    // Sky/ground ambient + soft fill from the left.
    const hemisphere = new THREE.HemisphereLight(0xc9e1f8, 0x8d7e69, 0.78);
    scene.add(hemisphere);
    hemisphereRef.current = hemisphere;
    const fill = new THREE.DirectionalLight(0xdceaf8, 0.36);
    fill.position.set(cx - 50, 35, cz + 10);
    fill.target.position.set(cx, 12, cz);
    scene.add(fill);
    scene.add(fill.target);
    fillRef.current = fill;
    // Lumen-equivalent bounce: warm ground bounce up into soffits/recesses
    // + cool sky bounce from behind-left (diffuse interreflection fake).
    const groundBounce = new THREE.DirectionalLight(0xe8d3ae, 0.08);
    groundBounce.position.set(cx + 18, -22, cz + 46);
    groundBounce.target.position.set(cx, 16, cz);
    scene.add(groundBounce); scene.add(groundBounce.target);
    groundBounceRef.current = groundBounce;
    const skyBounce = new THREE.DirectionalLight(0xcfe2f5, 0.12);
    skyBounce.position.set(cx - 40, 48, cz - 42);
    skyBounce.target.position.set(cx, 12, cz);
    scene.add(skyBounce); scene.add(skyBounce.target);

    const perspectiveCamera = new THREE.PerspectiveCamera(38, 1, 1.5, 620); // architectural, low distortion
    perspectiveCameraRef.current = perspectiveCamera;
    // Near plane 2 ft in front of the facade plane when placed by
    // placeCamera('ortho'), clipping foreground site objects behind it.
    const orthoCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 2, 220);
    orthoCameraRef.current = orthoCamera;
    activeCameraRef.current = perspectiveCamera;

    const controls = new OrbitControls(perspectiveCamera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 12;
    controls.maxDistance = 300;
    controls.minZoom = 0.35;
    controls.maxZoom = 8;
    controls.maxPolarAngle = 1.52;
    controls.minPolarAngle = 0.08;
    // Phone gestures: one finger orbit, two fingers pinch-zoom + pan.
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.zoomSpeed = 1.1;
    controls.panSpeed = 0.9;
    controls.rotateSpeed = 0.9;
    controlsRef.current = controls;
    placeCamera(propsRef.current.sheetRenderMode ? (propsRef.current.sheetCamera === 'hero' ? 'corner' : 'ortho') : 'corner');

    const content = new THREE.Group();
    scene.add(content);
    contentRef.current = content;

    // Render loop (damping needs continuous frames).
    let raf = 0;
    let disposed = false;
    let frameCount = 0;
    let fpsWindowStart = performance.now();
    const maxPixelRatio = Math.min(window.devicePixelRatio || 1, dprCap);
    const loop = () => {
      if (disposed) return;
      raf = requestAnimationFrame(loop);
      if (document.hidden) return;
      frameCount += 1;
      const nowMs = performance.now();
      if (nowMs - fpsWindowStart >= 2000) {
        const currentFps = Math.round((frameCount * 1000) / (nowMs - fpsWindowStart));
        frameCount = 0;
        fpsWindowStart = nowMs;
        setFps((prev) => (Math.abs(prev - currentFps) >= 2 ? currentFps : prev));
        // Adaptive quality: hold a smooth frame rate on phones by
        // stepping pixel ratio down under load, back up when headroom.
        const pr = renderer.getPixelRatio();
        if (currentFps < 24 && pr > 1) {
          renderer.setPixelRatio(Math.max(1, pr - 0.25));
          resize();
        } else if (currentFps > 55 && pr < maxPixelRatio) {
          renderer.setPixelRatio(Math.min(maxPixelRatio, pr + 0.25));
          resize();
        }
      }
      // While Render mode is open the path tracer owns the GPU; the live
      // raster view sits behind an opaque overlay anyway.
      if (renderModeOpenRef.current || exportingRef.current) return;
      controls.update();
      renderer.info.reset();
      const activeCamera = activeCameraRef.current ?? perspectiveCamera;
      // Stage 10: fenestra ortho-clean + dusk warmth, once per frame.
      updateFenestraShared(activeCamera, fenestraWarmRef.current);
      if (aoEffectiveRef.current && !aoFailedRef.current && aoComposerRef.current) {
        try {
          aoComposerRef.current.setCamera(activeCamera);
          aoComposerRef.current.render(skyMaterialRef.current);
        } catch (err) {
          // Preserve the established render: any composer failure on
          // this device falls back to direct rendering for the session.
          console.warn('AO composer unavailable, direct render:', err);
          aoFailedRef.current = true;
          aoComposerRef.current?.dispose();
          aoComposerRef.current = null;
          renderer.render(scene, activeCamera);
        }
      } else {
        // AO composer (n8ao + postprocessing) loads on first AO frame so
        // the 2D shell and plain 3D preview stay lean on phones; direct
        // render covers the frames until it arrives.
        if (aoEffectiveRef.current && !aoFailedRef.current && !aoLoadingRef.current) {
          aoLoadingRef.current = true;
          import('../lib/archAoComposer')
            .then(({ ArchAoComposer }) => {
              if (disposed || aoComposerRef.current) return;
              aoComposerRef.current = new ArchAoComposer(
                renderer,
                scene,
                activeCameraRef.current ?? perspectiveCamera,
                {
                  mode: aoModeEffectiveRef.current,
                  // Half-res AO on phones (small or coarse-pointer screens).
                  halfRes:
                    smallScreen ||
                    window.matchMedia?.('(pointer: coarse)').matches === true,
                }
              );
              aoComposerRef.current.setSize(
                Math.max(200, container.clientWidth),
                Math.max(200, container.clientHeight)
              );
            })
            .catch((err) => {
              console.warn('AO composer unavailable, direct render:', err);
              aoFailedRef.current = true;
            });
        }
        renderer.render(scene, activeCamera);
      }
      const qa = window as unknown as {
        __facadeDrawCalls?: number;
        __facadeTriangles?: number;
      };
      qa.__facadeDrawCalls = renderer.info.render.calls;
      qa.__facadeTriangles = renderer.info.render.triangles;
      updateHud();
    };
    const resize = () => {
      const w = Math.max(200, container.clientWidth);
      const h = Math.max(200, container.clientHeight);
      renderer.setSize(w, h, false);
      aoComposerRef.current?.setSize(w, h);
      perspectiveCamera.aspect = w / h;
      if (presetRef.current === 'corner' || presetRef.current === 'front') {
        perspectiveCamera.setViewOffset(w, h, 0, Math.round(h * -0.07), w, h);
      } else {
        perspectiveCamera.clearViewOffset();
      }
      perspectiveCamera.updateProjectionMatrix();
      // Refit the ortho frustum to the new aspect while preserving the
      // user's zoom and pan target.
      fitActiveOrthoCamera(orthoCamera, w / h);
    };
    resize();
    loop();

    const ro = new ResizeObserver(resize);
    ro.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      aoComposerRef.current?.dispose();
      aoComposerRef.current = null;
      studioCtrlRef.current?.dispose(scene, renderer, skyMaterialRef.current, cloudsRef.current);
      disposeGroup(content);
      disposeArchPlantMaterials();
      if (cloudsRef.current) { scene.remove(cloudsRef.current); cloudsRef.current.traverse((o) => { const sm = (o as THREE.Sprite).material as THREE.SpriteMaterial | undefined; if (sm) { sm.map?.dispose(); sm.dispose(); } }); cloudsRef.current = null; }
      sky.geometry.dispose();
      (sky.material as THREE.Material).dispose();
      if (hdriRegenTimerRef.current) window.clearTimeout(hdriRegenTimerRef.current);
      hdriEnvTexRef.current?.dispose();
      hdriEnvTexRef.current = null;
      roomEnvTexRef.current?.dispose();
      roomEnvTexRef.current = null;
      pmrem.dispose();
      pmremRef.current = null;
      for (const name of ['SheetBackdrop', 'SheetVegetationBillboards', 'SheetGroundLine']) {
        const obj = scene.getObjectByName(name);
        if (obj) { scene.remove(obj); disposeGroup(obj as THREE.Group); }
      }
      if (suOverlayRef.current) { scene.remove(suOverlayRef.current); disposeGroup(suOverlayRef.current); suOverlayRef.current = null; }
      if (suSelectionRef.current) { scene.remove(suSelectionRef.current); suSelectionRef.current.geometry.dispose(); (suSelectionRef.current.material as THREE.Material).dispose(); suSelectionRef.current = null; }
      if (overlayRef.current) { scene.remove(overlayRef.current); disposeGroup(overlayRef.current); overlayRef.current = null; }
      if (tapeOverlayRef.current) { scene.remove(tapeOverlayRef.current); disposeGroup(tapeOverlayRef.current); tapeOverlayRef.current = null; }
      for (const light of [sun, hemisphere, fill, groundBounce, skyBounce]) {
        if (light instanceof THREE.DirectionalLight) { light.shadow.map?.dispose(); light.target.parent?.remove(light.target); }
        light.dispose();
      }
      renderer.dispose();
      container.removeChild(canvas);
      rendererRef.current = null;
      sceneRef.current = null;
      perspectiveCameraRef.current = null;
      orthoCameraRef.current = null;
      activeCameraRef.current = null;
      controlsRef.current = null;
      contentRef.current = null;
      sunRef.current = null;
      hemisphereRef.current = null;
      fillRef.current = null;
      skyMaterialRef.current = null;
      designSignatureRef.current = null;
    };
    // Mount once; content rebuilds in the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Exact Colour follows Front Ortho by default; toggle forces it anywhere.
  useEffect(() => {
    if (sketchUpLookRef.current) return; // SketchUp Look wins over Exact
    if ((studioCtrlRef.current?.getMode() ?? 'standard') !== 'standard') return;
    applyExactColour(exactMode);
  }, [exactMode, applyExactColour]);

  useEffect(() => {
    if ((studioCtrlRef.current?.getMode() ?? 'standard') !== 'standard') return;
    applySketchUpLook(sketchUpLook);
    if (!sketchUpLook && exactModeRef.current) applyExactColour(true);
  }, [sketchUpLook, suStyle, applySketchUpLook, applyExactColour]);

  // Load saved vendor-photo textures from this device (IndexedDB), and
  // reload when a project file import replaces them (per-project photos).
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      vendorDbAll()
        .then(async (rows) => {
          if (cancelled) return;
          vendorTextures.clear();
          for (const rec of rows) {
            try { applyVendorRecord(rec, await vendorTextureFromDataUrl(rec)); } catch { /* skip bad record */ }
          }
          if (!cancelled) {
            designSignatureRef.current = null;
            setVendorStatus(rows.length
              ? `${rows.length} vendor texture${rows.length === 1 ? '' : 's'} loaded (saved with this project)`
              : 'No vendor textures in this project');
            setVendorVersion((v) => v + 1);
          }
        })
        .catch(() => { /* IndexedDB unavailable: procedural textures only */ });
    };
    load();
    window.addEventListener(VENDOR_TEXTURES_CHANGED_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(VENDOR_TEXTURES_CHANGED_EVENT, load);
    };
  }, []);

  const bumpVendor = useCallback(() => {
    designSignatureRef.current = null;
    setVendorVersion((v) => v + 1);
  }, []);

  const handleVendorFile = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const rec: VendorRecord = {
        slot: vendorSlot,
        dataUrl: String(reader.result),
        tileFt: vendorTileFt,
        rotationDeg: vendorRotation,
        roughness: vendorRoughness,
        name: file.name,
      };
      try {
        applyVendorRecord(rec, await vendorTextureFromDataUrl(rec));
        await vendorDbPut(rec);
        setVendorStatus(`${VENDOR_SLOTS.find((v) => v.id === vendorSlot)?.label}: ${file.name} applied (saved with this project)`);
        bumpVendor();
      } catch {
        setVendorStatus('Could not read that image — try a JPG or PNG photo.');
      }
    };
    reader.readAsDataURL(file);
  }, [vendorSlot, vendorTileFt, vendorRotation, vendorRoughness, bumpVendor]);

  const applyVendorSettings = useCallback(async () => {
    const slot = VENDOR_SLOTS.find((v) => v.id === vendorSlot);
    if (!slot) return;
    const current = vendorTextures.get(slot.kinds[0]);
    if (!current) { setVendorStatus('Upload a photo for this slot first.'); return; }
    const updated: VendorTexture = { ...current, tileFt: vendorTileFt, rotationDeg: vendorRotation, roughness: vendorRoughness, version: ++vendorVersionCounter };
    for (const kind of slot.kinds) vendorTextures.set(kind, updated);
    try {
      const rows = await vendorDbAll();
      const rec = rows.find((r) => r.slot === vendorSlot);
      if (rec) await vendorDbPut({ ...rec, tileFt: vendorTileFt, rotationDeg: vendorRotation, roughness: vendorRoughness });
    } catch { /* settings still apply for this session */ }
    setVendorStatus(`${slot.label}: tile ${vendorTileFt} ft, rotation ${vendorRotation}°, roughness ${vendorRoughness.toFixed(2)}`);
    bumpVendor();
  }, [vendorSlot, vendorTileFt, vendorRotation, vendorRoughness, bumpVendor]);

  const clearVendorSlot = useCallback(async () => {
    const slot = VENDOR_SLOTS.find((v) => v.id === vendorSlot);
    if (!slot) return;
    for (const kind of slot.kinds) vendorTextures.delete(kind);
    try { await vendorDbDelete(vendorSlot); } catch { /* session-only clear */ }
    setVendorStatus(`${slot.label}: back to built-in material`);
    bumpVendor();
  }, [vendorSlot, bumpVendor]);

  // --- Rebuild building + setting whenever the live design changes --------
  useEffect(() => {
    const scene = sceneRef.current;
    const content = contentRef.current;
    if (!scene || !content) return;
    // Stage 10 QA A/B flags (same pattern as facade-instancing).
    let fenestra = true;
    let plants = true;
    try {
      fenestra = window.localStorage.getItem('facade-fenestra') !== 'off';
      plants = window.localStorage.getItem('facade-plants') !== 'off';
    } catch { /* storage unavailable: both stay on */ }
    const signature = designSignature(
      model,
      elements,
      floorColors,
      floorFinishes,
      parapetStyle,
      `${cornerSide}|${sideWidthsFeet?.left ?? ''}|${sideWidthsFeet?.right ?? ''}|fenestra:${fenestra}|plants:${plants}`,
      parapetColors,
      floorMaterials
    );
    if (
      signature !== null &&
      signature === designSignatureRef.current &&
      content.children.length > 0
    ) {
      return;
    }
    if (exactAppliedRef.current) applyExactColour(false);
    if (suAppliedRef.current) applySketchUpLook(false);
    if ((studioCtrlRef.current?.getMode() ?? 'standard') !== 'standard') {
      studioCtrlRef.current?.restore(
        scene,
        rendererRef.current,
        skyMaterialRef.current,
        cloudsRef.current
      );
    }
    disposeGroup(content);
    const m = model;
    const W = m.plotWidthInches * IN;
    const D = buildingDepthFt(W, sideWidthsFeet, cornerSide);
    // v17.94: building elements in a cut void are not built (2D warns);
    // compound/gate elements live in the open gap.
    const notInCut = (el: FacadeElement, side: FacadeSide) =>
      isCompoundElementKind(el.kind) || !elementInCutZone(el, m.floors, side, W * 12, D * 12);
    const frontElements = elements.filter(
      (el) => (el.side ?? 'front') === 'front' && notInCut(el, 'front')
    );
    const sideElementsRaw = elements.filter((el) => el.side === cornerSide);
    const faceZ = computeFaceZ(frontElements, D, m);
    const openings = computeOpenings(frontElements);
    const ctx: BuildCtx = {
      group: content,
      mats: new Map(),
      depth: D,
      faceZ,
      openingIds: computeOpeningIds(frontElements),
      model: m,
      side: 'front',
      cornerSide,
      elements,
      allElements: elements,
      floorColors,
      floorFinishes,
      floorMaterials,
      fenestra,
      plants,
    };
    buildSetting(ctx);
    buildMass(ctx, openings);
    buildParapet(ctx, parapetStyle, parapetColors);
    // Front elevation group (named for GLB / SketchUp export).
    withGroup(ctx, 'Front_Elevation', () => {
      frontElements.forEach((el, i) => buildElement(ctx, el, i));
    });
    // BOTH side elevations, rotated 90 degrees at their true corners.
    // Outside-v2 convention: Left x runs rear->front, Right x runs
    // front->rear, so a proper rotation (no mirroring) puts every element
    // exactly as drawn in 2D — handles, hinges, slopes and stairs keep
    // their handedness on both sides. Building both sides (not only the
    // corner side) keeps Ortho, GLB and .skp complete for Left and Right.
    for (const side of ['left', 'right'] as const) {
      const rawSideElements = elements.filter((el) => el.side === side && notInCut(el, side));
      const shiftIn =
        side === 'left' ? leftOffsetFt(W, sideWidthsFeet, cornerSide) * 12 : 0;
      const sideElements =
        shiftIn === 0
          ? rawSideElements
          : rawSideElements.map((el) => ({ ...el, xInches: el.xInches + shiftIn }));
      const sModel = sideModelFor(m, D);
      const sideFaceZ = computeFaceZ(sideElements, W);
      const sideOpenings = computeOpenings(sideElements);
      const sideGroup = new THREE.Group();
      sideGroup.name =
        side === 'left' ? 'Left_Side_Elevation' : 'Right_Side_Elevation';
      if (side === 'right') {
        // local (x,y,z) -> world (z, y, D-x): x=0 front corner, +z outward
        sideGroup.rotation.y = Math.PI / 2;
        sideGroup.position.set(0, 0, D);
      } else {
        // local (x,y,z) -> world (W-z, y, x): x=0 rear, x=D front, +z outward
        sideGroup.rotation.y = -Math.PI / 2;
        sideGroup.position.set(W, 0, 0);
      }
      content.add(sideGroup);
      const sideCtx: BuildCtx = {
        group: sideGroup,
        mats: ctx.mats,
        depth: W,
        faceZ: sideFaceZ,
        openingIds: computeOpeningIds(sideElements),
        model: sModel,
        frontModel: m,
        side,
        cornerSide,
        elements: sideElements,
        allElements: elements,
        floorColors,
        floorFinishes,
        floorMaterials,
        fenestra,
        plants,
      };
      buildSideSkin(sideCtx, sideOpenings);
      sideElements.forEach((el, i) => buildElement(sideCtx, el, i));
    }
    // Rear elevation group: proper 180-degree rotation at the rear wall.
    // Local (x,y,z) -> world (W-x, y, D-z): local face z=D is the rear
    // wall (world z=0), protrusions point outward (-z), and design x
    // reads left-to-right as seen from behind — no mirroring.
    {
      const rearElements = elements.filter((el) => el.side === 'rear' && notInCut(el, 'rear'));
      const rearFaceZ = computeFaceZ(rearElements, D);
      const rearOpenings = computeOpenings(rearElements);
      const rearGroup = new THREE.Group();
      rearGroup.name = 'Rear_Elevation';
      rearGroup.rotation.y = Math.PI;
      rearGroup.position.set(W, 0, D);
      content.add(rearGroup);
      const rearCtx: BuildCtx = {
        group: rearGroup,
        mats: ctx.mats,
        depth: D,
        faceZ: rearFaceZ,
        openingIds: computeOpeningIds(rearElements),
        model: m,
        frontModel: m,
        side: 'rear',
        cornerSide,
        elements: rearElements,
        allElements: elements,
        floorColors,
        floorFinishes,
        floorMaterials,
        fenestra,
        plants,
      };
      buildSideSkin(rearCtx, rearOpenings);
      rearElements.forEach((el, i) => buildElement(rearCtx, el, i));
    }
    // Stage 3 instancing: repeated railings/slats/jaali/balusters/posts
    // become InstancedMesh, foliage merges by material. Parent groups
    // (element nodes) are never crossed, so picking/selection/drag and
    // export structure are unchanged. QA A/B: localStorage
    // 'facade-instancing' = 'off' restores the exact Stage 2 scene.
    {
      let stats: InstancingStats;
      let instancingOff = false;
      try {
        instancingOff = window.localStorage.getItem('facade-instancing') === 'off';
      } catch { /* storage unavailable: optimisation stays on */ }
      if (instancingOff) {
        let count = 0;
        content.traverse((o) => { if ((o as THREE.Mesh).isMesh) count += 1; });
        stats = {
          enabled: false, meshesBefore: count, meshesAfter: count,
          instancedGroups: 0, instancedInstances: 0,
          mergedGroups: 0, mergedMeshes: 0, topGroups: [],
        };
      } else {
        stats = optimizeRepeatedGeometry(content, SHARED_UNIT_GEOS);
      }
      (window as unknown as { __facadeInstancing?: InstancingStats }).__facadeInstancing = stats;
      // Stage 6 QA hook (same pattern as __facadeInstancing): cast a ray
      // through the built scene and report the first hits, so proofs can
      // verify openings are genuinely see-through (jaali gap reaches the
      // interior / far side, spandrel corner hits wall, etc.).
      (window as unknown as {
        __facadeRaycast?: (
          origin: [number, number, number],
          dir: [number, number, number]
        ) => { name: string; distance: number }[];
      }).__facadeRaycast = (origin, dir) => {
        const rc = new THREE.Raycaster(
          new THREE.Vector3(...origin),
          new THREE.Vector3(...dir).normalize(),
          0,
          400
        );
        return rc
          .intersectObject(content, true)
          .slice(0, 8)
          .map((hit) => ({
            name: hit.object.name || hit.object.parent?.name || '(unnamed)',
            distance: Math.round(hit.distance * 100) / 100,
          }));
      };
      const host = containerRef.current;
      if (host) {
        host.dataset.libraryMaterials = JSON.stringify(floorMaterials ?? {});
        host.dataset.instancing = stats.enabled ? 'on' : 'off';
        host.dataset.meshesBefore = String(stats.meshesBefore);
        host.dataset.meshesAfter = String(stats.meshesAfter);
        // Stage 10 proof stats: fenestra panes + instanced leaf cards.
        let fenestraPanes = 0;
        let leafInstances = 0;
        let plantGroups = 0;
        content.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (mesh.isMesh && !Array.isArray(mesh.material) &&
              (mesh.material as THREE.Material).userData.__fenestra) fenestraPanes += 1;
          const im = o as THREE.InstancedMesh;
          if (im.isInstancedMesh && /Leaf|Frond|Bract/.test(im.name)) leafInstances += im.count;
          if (o.userData.plantStats) plantGroups += 1;
        });
        host.dataset.fenestra = fenestra ? 'on' : 'off';
        host.dataset.fenestraPanes = String(fenestraPanes);
        host.dataset.plants = plants ? 'on' : 'off';
        host.dataset.plantGroups = String(plantGroups);
        host.dataset.leafInstances = String(leafInstances);
      }
    }
    designSignatureRef.current = signature;
    if (sunRef.current) fitSunShadowFrustum(sunRef.current);
    markShadowsDirty();
    // Photoreal sheet: billboard foliage replaces low-poly setting trees.
    if (propsRef.current.sheetRenderMode === 'photoreal' || propsRef.current.sheetRenderMode === 'pathtraced') {
      content.traverse((o) => { if (o.name === 'Trees') o.visible = false; });
    }
    if (sketchUpLookRef.current) applySketchUpLook(true);
    else if (exactModeRef.current) applyExactColour(true);

    // Refit the camera only when the building footprint/height changes.
    const dims = { w: m.plotWidthInches + D * 12, h: m.totalHeightInches };
    if (
      prevDimsRef.current.w !== 0 &&
      (prevDimsRef.current.w !== dims.w || prevDimsRef.current.h !== dims.h)
    ) {
      placeCamera(presetRef.current);
    }
    prevDimsRef.current = dims;
  }, [model, elements, floorColors, floorFinishes, floorMaterials, parapetStyle, parapetColors, cornerSide, sideWidthsFeet, placeCamera, vendorVersion, applyExactColour, applySketchUpLook]);

  // Architectural studio modes (SketchUp Clay / Hand-Rendered 3D): re-applies
  // after every scene rebuild above, so element edits, preset loads and
  // vendor texture changes keep the active studio look automatically.
  useEffect(() => {
    const scene = sceneRef.current;
    const content = contentRef.current;
    if (!scene || !content) return;
    const ctrl = (studioCtrlRef.current ??= new ArchThreeStudioController());
    const studioSig = [
      studioMode,
      designSignatureRef.current ?? '',
      vendorVersion,
      sunSettings.realSunEnabled ? '1' : '0',
      sunSettings.sunAngleDeg,
      sunSettings.shadowIntensity,
      sunSettings.lightingMode,
      sunSettings.dateISO,
      sunSettings.timeMinutes,
      sunSettings.facingDeg,
      sunSettings.latitudeDeg,
      sunSettings.longitudeDeg,
    ].join('|');
    if (studioSigRef.current === studioSig && ctrl.getMode() === studioMode) return;
    studioSigRef.current = studioSig;
    if (studioMode !== 'standard') {
      if (exactAppliedRef.current) applyExactColour(false);
      if (suAppliedRef.current) applySketchUpLook(false);
    }
    const W = model.plotWidthInches * IN;
    const D = buildingDepthFt(W, sideWidthsFeet, cornerSide);
    ctrl.applyMode(studioMode, {
      scene,
      content,
      model,
      depthFeet: D,
      renderer: rendererRef.current,
      skyMaterial: skyMaterialRef.current,
      clouds: cloudsRef.current,
      sunSettings,
    });
    markShadowsDirty();
  }, [
    studioMode,
    sunSettings,
    model,
    elements,
    floorColors,
    floorFinishes,
    floorMaterials,
    parapetStyle,
    parapetColors,
    sideWidthsFeet,
    cornerSide,
    vendorVersion,
    applyExactColour,
    applySketchUpLook,
  ]);

  // Stage 9: HDRI toggle / return from studio modes re-applies the
  // environment (studio restore may reinstate a pre-toggle texture).
  useEffect(() => {
    applyEnvironment();
  }, [hdriEffective, studioMode, applyEnvironment]);

  // Stage 9: AO engine switch swaps the composer pass in place; a failed
  // engine gets a fresh chance under the other one.
  useEffect(() => {
    aoFailedRef.current = false;
    aoLoadingRef.current = false;
    aoComposerRef.current?.setMode(aoModeEffective);
    const host = containerRef.current;
    if (host) host.dataset.aoMode = aoModeEffective;
  }, [aoModeEffective]);

  // Stage 9: keep the HDRI sun disc on the shared real-sun direction.
  // Debounced (time slider drags), skipped while a studio mode owns the
  // scene (its saved environment must stay valid), re-checked on return.
  useEffect(() => {
    if (studioMode !== 'standard') return;
    const dir = sunSettings.realSunEnabled
      ? realSunShadow(sunSettings).sunVector
      : (() => {
          const len = Math.hypot(80, 52, 36);
          return { x: 80 / len, y: 52 / len, z: 36 / len };
        })();
    const last = hdriSunDirRef.current;
    if (
      last &&
      hdriLightingModeRef.current === sunSettings.lightingMode &&
      last.x * dir.x + last.y * dir.y + last.z * dir.z > 0.99985
    ) {
      return; // < ~1 degree + same lighting mode: same sky
    }
    if (hdriRegenTimerRef.current) {
      window.clearTimeout(hdriRegenTimerRef.current);
    }
    hdriRegenTimerRef.current = window.setTimeout(() => {
      bakeHdriEnvironment(dir, sunSettings.lightingMode);
      applyEnvironment();
    }, 350);
  }, [sunSettings, studioMode, bakeHdriEnvironment, applyEnvironment]);

  useEffect(() => {
    return () => {
      studioCtrlRef.current?.dispose(
        sceneRef.current,
        rendererRef.current,
        skyMaterialRef.current,
        cloudsRef.current
      );
    };
  }, []);

  // RenderMode / GLB / SKP must read clean original PBR materials, never the
  // clay/hand-rendered studio look: restore before export, re-apply after
  // (mirrors the renderRestoreExactRef / renderRestoreSuRef pattern).
  const restoreStudioForExport = useCallback((): ThreeStudioMode => {
    const mode = studioCtrlRef.current?.getMode() ?? 'standard';
    studioSigRef.current = null;
    if (mode !== 'standard') {
      studioCtrlRef.current?.restore(
        sceneRef.current,
        rendererRef.current,
        skyMaterialRef.current,
        cloudsRef.current
      );
    }
    return mode;
  }, []);

  const reapplyStudioAfterExport = useCallback((mode: ThreeStudioMode) => {
    if (mode === 'standard') return;
    const scene = sceneRef.current;
    const content = contentRef.current;
    if (!scene || !content || !studioCtrlRef.current) return;
    const m = propsRef.current.model;
    const W = m.plotWidthInches * IN;
    const D = buildingDepthFt(W, propsRef.current.sideWidthsFeet, propsRef.current.cornerSide);
    studioCtrlRef.current.applyMode(mode, {
      scene,
      content,
      model: m,
      depthFeet: D,
      renderer: rendererRef.current,
      skyMaterial: skyMaterialRef.current,
      clouds: cloudsRef.current,
      sunSettings: readStoredSunSettings(),
    });
  }, []);

  const handleZoomStep = useCallback((direction: 1 | -1) => {
    const camera = activeCameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    if (camera instanceof THREE.OrthographicCamera) {
      camera.zoom = THREE.MathUtils.clamp(
        camera.zoom * (direction > 0 ? 1.25 : 1 / 1.25),
        0.35,
        8
      );
      camera.updateProjectionMatrix();
      controls.update();
      updateHud();
      return;
    }
    const off = camera.position.clone().sub(controls.target);
    const len = THREE.MathUtils.clamp(
      off.length() * (direction > 0 ? 1 / 1.25 : 1.25),
      12,
      300
    );
    off.setLength(len);
    camera.position.copy(controls.target).add(off);
    controls.update();
    updateHud();
  }, [updateHud]);

  const download4K = useCallback(() => {
    const renderer = rendererRef.current;
    const camera = activeCameraRef.current;
    const scene = sceneRef.current;
    if (!renderer || !camera || !scene || exportingRef.current) return;
    setRendering4k(true);
    exportingRef.current = true;
    requestAnimationFrame(() => {
      const size = new THREE.Vector2();
      renderer.getSize(size);
      const pr = renderer.getPixelRatio();
      const renderFrame = () => {
        updateFenestraShared(camera, fenestraWarmRef.current);
        renderer.shadowMap.needsUpdate = true;
        if (aoEffectiveRef.current && !aoFailedRef.current && aoComposerRef.current) {
          try { aoComposerRef.current.setCamera(camera); aoComposerRef.current.render(skyMaterialRef.current); return; }
          catch { /* fall through to direct */ }
        }
        renderer.render(scene, camera);
      };
      const restore = () => {
        renderer.setPixelRatio(pr);
        renderer.setSize(size.x, size.y, false);
        aoComposerRef.current?.setSize(size.x, size.y);
        if (camera instanceof THREE.OrthographicCamera) fitActiveOrthoCamera(camera, size.x / Math.max(1, size.y));
        else { camera.aspect = size.x / Math.max(1, size.y); camera.updateProjectionMatrix(); }
        renderFrame();
        exportingRef.current = false;
        setRendering4k(false);
      };
      try {
        renderer.setPixelRatio(1);
        renderer.setSize(3840, 2160, false);
        aoComposerRef.current?.setSize(3840, 2160);
        if (camera instanceof THREE.OrthographicCamera) {
          const halfHeight = (camera.top - camera.bottom) / 2;
          const halfWidth = halfHeight * (3840 / 2160);
          camera.left = -halfWidth; camera.right = halfWidth;
          camera.updateProjectionMatrix();
        } else { camera.aspect = 3840 / 2160; camera.updateProjectionMatrix(); }
        renderFrame();
        renderer.domElement.toBlob((blob) => {
          if (blob) {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url; a.download = 'facade-3d-4k.png'; a.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 5000);
          }
          restore();
        }, 'image/png');
      } catch { restore(); }
    });
  }, [fitActiveOrthoCamera]);

  const openRenderMode = useCallback(() => {
    if (presetRef.current === 'ortho') {
      const perspectiveCamera = perspectiveCameraRef.current;
      const controls = controlsRef.current;
      if (perspectiveCamera && controls) {
        const m = propsRef.current.model;
        const W = m.plotWidthInches * IN;
        const H = m.totalHeightInches * IN;
        const D = buildingDepthFt(W, propsRef.current.sideWidthsFeet, propsRef.current.cornerSide);
        const dist = Math.max(
          45,
          ((H / 2) / Math.tan(THREE.MathUtils.degToRad(21))) * 1.18
        );
        perspectiveCamera.position.set(W / 2, H / 2, D + dist);
        perspectiveCamera.lookAt(controls.target);
        perspectiveCamera.updateMatrixWorld(true);
      }
    }
    renderRestoreStudioRef.current = restoreStudioForExport();
    renderRestoreExactRef.current = exactAppliedRef.current;
    if (exactAppliedRef.current) applyExactColour(false);
    renderRestoreSuRef.current = suAppliedRef.current;
    if (suAppliedRef.current) applySketchUpLook(false);
    renderModeOpenRef.current = true;
    setRenderModeOpen(true);
  }, [applyExactColour, applySketchUpLook, restoreStudioForExport]);

  const closeRenderMode = useCallback(() => {
    renderModeOpenRef.current = false;
    setRenderModeOpen(false);
    if (renderRestoreSuRef.current) applySketchUpLook(true);
    else if (renderRestoreExactRef.current && exactModeRef.current) applyExactColour(true);
    reapplyStudioAfterExport(renderRestoreStudioRef.current);
    renderRestoreExactRef.current = false;
    renderRestoreSuRef.current = false;
    renderRestoreStudioRef.current = 'standard';
  }, [applyExactColour, applySketchUpLook, reapplyStudioAfterExport]);

  const renderModeRasterFallback = useCallback(() => {
    closeRenderMode();
    window.setTimeout(() => download4K(), 100);
  }, [closeRenderMode, download4K]);


  // --- Drag-and-drop in 3D (2026-12-13) -----------------------------------
  // Drag a library element onto the 3D wall (ghost + snap guides), or
  // click a library item to arm it and click the wall to place. Select an
  // element in 3D and drag it (or use the Move toggle) to move it on the
  // facade plane. Every drop/move writes the same FacadeElement the 2D
  // canvas uses, so 2D, BOQ, GLB and SKP all stay in sync. Placement is on
  // the front facade plane (the 2D elevation model); side returns belong
  // to corner elements themselves.
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const [moveMode, setMoveMode] = useState(false);
  const moveModeRef = useRef(false);
  moveModeRef.current = moveMode;
  const overlayRef = useRef<THREE.Group | null>(null);
  // SketchUp-style editing state: handles, typed dimension, tape measure.
  const [tapeMode, setTapeMode] = useState(false);
  const tapeModeRef = useRef(false);
  tapeModeRef.current = tapeMode;
  const [tapeLabel, setTapeLabel] = useState('');
  const tapePtsRef = useRef<THREE.Vector3[]>([]);
  const tapeOverlayRef = useRef<THREE.Group | null>(null);
  const [editHud, setEditHud] = useState<{ label: string; inches: number } | null>(null);
  const [editDimText, setEditDimText] = useState('');
  const editKindRef = useRef<'width' | 'height' | 'projection' | 'move' | null>(null);
  const editDragRef = useRef<{
    type: 'move' | 'resize-e' | 'resize-n' | 'push-pull';
    id: string;
    orig: FacadeElement;
    startXIn: number;
    startYIn: number;
    handleWorld: THREE.Vector3;
    normalWorld: THREE.Vector3;
    startT: number | null;
  } | null>(null);
  const armedPlacementRef = useRef<Omit<FacadeElement, 'id'> | null>(null);
  const moveDragRef = useRef<{
    id: string;
    startXIn: number;
    startYIn: number;
    origXIn: number;
    origYIn: number;
    group: THREE.Object3D;
    basePos: THREE.Vector3;
    nextXIn: number;
    nextYIn: number;
    moved: boolean;
  } | null>(null);
  const interactionPropsRef = useRef({ selectedId, onSelectElement, onMoveElement, onPlaceElement, onCancelArm, armedKind, onUpdateElement, onBeginHistoryBatch });
  interactionPropsRef.current = { selectedId, onSelectElement, onMoveElement, onPlaceElement, onCancelArm, armedKind, onUpdateElement, onBeginHistoryBatch };

  const ensureOverlay = useCallback((): THREE.Group | null => {
    const scene = sceneRef.current;
    if (!scene) return null;
    if (!overlayRef.current || overlayRef.current.parent !== scene) {
      const g = new THREE.Group();
      g.name = 'DragDropOverlay';
      scene.add(g);
      overlayRef.current = g;
    }
    return overlayRef.current;
  }, []);

  const clearOverlay = useCallback(() => {
    const g = overlayRef.current;
    if (!g) return;
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry && !SHARED_UNIT_GEOS.has(mesh.geometry) && mesh.geometry !== unitBoxEdges) mesh.geometry.dispose();
      const m = mesh.material as THREE.Material | undefined;
      if (m) m.dispose();
    });
    g.clear();
  }, []);

  const facadePoint = useCallback(
    (
      clientX: number,
      clientY: number,
      forceSide?: FacadeSide
    ): { xInches: number; yInches: number; depthFt: number; side: FacadeSide } | null => {
      const container = containerRef.current;
      const camera = activeCameraRef.current;
      if (!container || !camera) return null;
      const rect = container.getBoundingClientRect();
      if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;
      const m = propsRef.current.model;
      const W = m.plotWidthInches * IN;
      const H = m.totalHeightInches * IN;
      const D = buildingDepthFt(W, propsRef.current.sideWidthsFeet, propsRef.current.cornerSide);
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, camera);
      type Hit = { xInches: number; yInches: number; depthFt: number; side: FacadeSide; dist: number };
      const hits: Hit[] = [];
      const tryPlane = (
        normal: THREE.Vector3,
        constant: number,
        side: FacadeSide,
        toLocal: (h: THREE.Vector3) => { u: number; ok: boolean }
      ) => {
        const hit = new THREE.Vector3();
        if (!ray.ray.intersectPlane(new THREE.Plane(normal, constant), hit)) return;
        const { u, ok } = toLocal(hit);
        if (!ok || hit.y < -2 || hit.y > H + 4) return;
        hits.push({
          xInches: u * 12,
          yInches: hit.y * 12,
          depthFt: D,
          side,
          dist: camera.position.distanceTo(hit),
        });
      };
      if (!forceSide || forceSide === 'front') {
        tryPlane(new THREE.Vector3(0, 0, 1), -D, 'front', (h) => ({
          u: h.x,
          ok: h.x >= -3 && h.x <= W + 3,
        }));
      }
      if (!forceSide || forceSide === 'rear') {
        // Rear wall plane z=0; design x reads left-to-right from behind.
        tryPlane(new THREE.Vector3(0, 0, 1), 0, 'rear', (h) => ({
          u: W - h.x,
          ok: h.x >= -3 && h.x <= W + 3,
        }));
      }
      // Both side wall planes. Outside-v2 u: Left x rear->front (u = z),
      // Right x front->rear (u = D - z).
      for (const side of ['left', 'right'] as const) {
        if (forceSide && forceSide !== side) continue;
        const planeX = side === 'left' ? 0 : W;
        const off = side === 'left'
          ? leftOffsetFt(W, propsRef.current.sideWidthsFeet, propsRef.current.cornerSide)
          : 0;
        tryPlane(new THREE.Vector3(1, 0, 0), -planeX, side, (h) => ({
          u: side === 'left' ? h.z - off : D - h.z,
          ok: h.z >= -3 && h.z <= D + 3,
        }));
      }
      if (hits.length === 0) return null;
      hits.sort((a, b) => a.dist - b.dist);
      const { dist: _dist, ...best } = hits[0];
      return best;
    },
    []
  );

  const snapToGuides = useCallback(
    (
      xIn: number,
      yIn: number,
      wIn: number,
      hIn: number,
      excludeId?: string,
      side: FacadeSide = 'front'
    ): { xInches: number; yInches: number; guideX: number[]; guideY: number[] } => {
      const m = propsRef.current.model;
      const els = propsRef.current.elements.filter(
        (o) => (o.side ?? 'front') === side
      );
      const sideWidthIn =
        side === 'front' || side === 'rear'
          ? m.plotWidthInches
          : (propsRef.current.sideWidthsFeet?.[side] ??
              buildingDepthFt(m.plotWidthInches * IN, propsRef.current.sideWidthsFeet, propsRef.current.cornerSide)) * 12;
      const xTargets: number[] = [0, sideWidthIn / 2, sideWidthIn];
      const yTargets: number[] = [0, m.plinthTopInches, m.terraceLevelInches, m.parapetTopInches];
      for (const f of m.floors) {
        yTargets.push(f.floorLevelInches, f.ceilingLevelInches, f.slabTopInches, f.floorLevelInches + 84);
      }
      for (const o of els) {
        if (o.id === excludeId) continue;
        xTargets.push(o.xInches, o.xInches + o.widthInches / 2, o.xInches + o.widthInches);
        yTargets.push(o.yInches, o.yInches + o.heightInches / 2, o.yInches + o.heightInches);
      }
      const SNAP = 6;
      let bestX = xIn;
      let guideX: number[] = [];
      let bestDx = SNAP + 1;
      for (const anchor of [xIn, xIn + wIn / 2, xIn + wIn]) {
        for (const t of xTargets) {
          const d = Math.abs(anchor - t);
          if (d < bestDx) {
            bestDx = d;
            bestX = xIn + (t - anchor);
            guideX = [t];
          }
        }
      }
      if (bestDx > SNAP) { bestX = xIn; guideX = []; }
      let bestY = yIn;
      let guideY: number[] = [];
      let bestDy = SNAP + 1;
      for (const anchor of [yIn, yIn + hIn / 2, yIn + hIn]) {
        for (const t of yTargets) {
          const d = Math.abs(anchor - t);
          if (d < bestDy) {
            bestDy = d;
            bestY = yIn + (t - anchor);
            guideY = [t];
          }
        }
      }
      if (bestDy > SNAP) { bestY = yIn; guideY = []; }
      return { xInches: Math.round(bestX), yInches: Math.round(bestY), guideX, guideY };
    },
    []
  );

  const drawGhost = useCallback(
    (
      xIn: number,
      yIn: number,
      wIn: number,
      hIn: number,
      guideX: number[],
      guideY: number[],
      depthFt: number,
      side: FacadeSide = 'front'
    ) => {
      const overlay = ensureOverlay();
      if (!overlay) return;
      clearOverlay();
      const m = propsRef.current.model;
      const W = m.plotWidthInches * IN;
      const H = m.totalHeightInches * IN;
      const ghost = new THREE.Mesh(
        unitBox,
        new THREE.MeshBasicMaterial({
          color: 0x1d6feb,
          transparent: true,
          opacity: 0.32,
          depthTest: false,
        })
      );
      const D = buildingDepthFt(W, propsRef.current.sideWidthsFeet, propsRef.current.cornerSide);
      const leftOff = leftOffsetFt(W, propsRef.current.sideWidthsFeet, propsRef.current.cornerSide);
      const gd = Math.max(0.3, depthFt);
      if (side === 'front') {
        ghost.scale.set(Math.max(0.2, wIn * IN), Math.max(0.2, hIn * IN), gd);
        ghost.position.set((xIn + wIn / 2) * IN, (yIn + hIn / 2) * IN, D + gd / 2 + 0.06);
      } else if (side === 'rear') {
        ghost.scale.set(Math.max(0.2, wIn * IN), Math.max(0.2, hIn * IN), gd);
        ghost.position.set(W - (xIn + wIn / 2) * IN, (yIn + hIn / 2) * IN, -gd / 2 - 0.06);
      } else {
        ghost.scale.set(gd, Math.max(0.2, hIn * IN), Math.max(0.2, wIn * IN));
        ghost.position.set(
          side === 'left' ? -gd / 2 - 0.06 : W + gd / 2 + 0.06,
          (yIn + hIn / 2) * IN,
          side === 'left'
            ? leftOff + (xIn + wIn / 2) * IN
            : D - (xIn + wIn / 2) * IN
        );
      }
      ghost.renderOrder = 40;
      ghost.name = 'DropGhost';
      overlay.add(ghost);
      const edges = new THREE.LineSegments(
        unitBoxEdges,
        new THREE.LineBasicMaterial({ color: 0x1d6feb, depthTest: false })
      );
      edges.scale.copy(ghost.scale);
      edges.position.copy(ghost.position);
      edges.renderOrder = 41;
      overlay.add(edges);
      const guideMat = new THREE.LineBasicMaterial({ color: 0xe11d9e, depthTest: false });
      for (const gx of guideX) {
        const pts =
          side === 'front'
            ? [new THREE.Vector3(gx * IN, -1, D + 0.4), new THREE.Vector3(gx * IN, H + 2, D + 0.4)]
            : side === 'rear'
              ? [new THREE.Vector3(W - gx * IN, -1, -0.4), new THREE.Vector3(W - gx * IN, H + 2, -0.4)]
              : [
                new THREE.Vector3(side === 'left' ? -0.4 : W + 0.4, -1, side === 'left' ? leftOff + gx * IN : D - gx * IN),
                new THREE.Vector3(side === 'left' ? -0.4 : W + 0.4, H + 2, side === 'left' ? leftOff + gx * IN : D - gx * IN),
              ];
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          guideMat
        );
        line.renderOrder = 42;
        overlay.add(line);
      }
      for (const gy of guideY) {
        const pts =
          side === 'front'
            ? [new THREE.Vector3(-2, gy * IN, D + 0.4), new THREE.Vector3(W + 2, gy * IN, D + 0.4)]
            : side === 'rear'
              ? [new THREE.Vector3(-2, gy * IN, -0.4), new THREE.Vector3(W + 2, gy * IN, -0.4)]
              : [
                new THREE.Vector3(side === 'left' ? -0.4 : W + 0.4, gy * IN, -2),
                new THREE.Vector3(side === 'left' ? -0.4 : W + 0.4, gy * IN, D + 2),
              ];
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          guideMat
        );
        line.renderOrder = 42;
        overlay.add(line);
      }
    },
    [clearOverlay, ensureOverlay]
  );

  const placementAt = useCallback(
    (kind: ElementKind, clientX: number, clientY: number) => {
      const pt = facadePoint(clientX, clientY);
      if (!pt) return null;
      const frontM = propsRef.current.model;
      const m =
        pt.side === 'front' || pt.side === 'rear'
          ? frontM
          : sideModelFor(
              frontM,
              propsRef.current.sideWidthsFeet?.[pt.side] ??
                buildingDepthFt(frontM.plotWidthInches * IN, propsRef.current.sideWidthsFeet, propsRef.current.cornerSide)
            );
      const placed = computeDropPlacement(kind, pt.xInches, pt.yInches, m, true);
      const snapped = snapToGuides(placed.xInches, placed.yInches, placed.widthInches, placed.heightInches, undefined, pt.side);
      const clamped = clampElementPosition(
        snapped.xInches,
        snapped.yInches,
        placed.widthInches,
        placed.heightInches,
        m,
        kind
      );
      return {
        placement: { ...placed, side: pt.side, xInches: clamped.xInches, yInches: clamped.yInches },
        guideX: snapped.guideX,
        guideY: snapped.guideY,
      };
    },
    [facadePoint, snapToGuides]
  );

  // Library drag over the 3D view: ghost + report placement to App, which
  // writes the element on pointer-up (same drop as 2D).
  useEffect(() => {
    if (!libraryDrag) {
      if (!interactionPropsRef.current.armedKind && !moveDragRef.current) clearOverlay();
      onLibraryGhost?.(null);
      return;
    }
    const result = placementAt(libraryDrag.kind, libraryDrag.clientX, libraryDrag.clientY);
    if (!result) {
      clearOverlay();
      onLibraryGhost?.(null);
      return;
    }
    const p = result.placement;
    drawGhost(p.xInches, p.yInches, p.widthInches, p.heightInches, result.guideX, result.guideY, 1.2, p.side ?? 'front');
    onLibraryGhost?.(p);
  }, [libraryDrag, placementAt, drawGhost, clearOverlay, onLibraryGhost]);

  // Selection highlight in 3D (blue bounding box, SketchUp-style).
  useEffect(() => {
    if (!selectedId) {
      if (!interactionPropsRef.current.armedKind && !moveDragRef.current && !libraryDrag) {
        clearOverlay();
        setEditHud(null);
      }
      return;
    }
    const raf = requestAnimationFrame(() => {
      const content = contentRef.current;
      const overlay = ensureOverlay();
      if (!content || !overlay || moveDragRef.current || libraryDrag) return;
      let group: THREE.Object3D | undefined;
      content.traverse((c) => { if (c.userData.elementId === selectedId) group = c; });
      if (!group) return;
      clearOverlay();
      const helper = new THREE.BoxHelper(group, 0x1d6feb);
      (helper.material as THREE.Material).depthTest = false;
      helper.renderOrder = 39;
      overlay.add(helper);
      // SketchUp-style edit handles on the selected element.
      const el = propsRef.current.elements.find((o) => o.id === selectedId);
      if (el && interactionPropsRef.current.onUpdateElement) {
        group.updateMatrixWorld(true);
        const box3 = new THREE.Box3().setFromObject(group);
        const centre = box3.getCenter(new THREE.Vector3());
        const q = group.getWorldQuaternion(new THREE.Quaternion());
        const xDir = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
        const zDir = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
        const wFt = el.widthInches * IN;
        const hFt = el.heightInches * IN;
        const mkHandle = (type: string, pos: THREE.Vector3, color: number, size = 0.42) => {
          const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(size, size, size),
            new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 })
          );
          mesh.position.copy(pos);
          mesh.renderOrder = 50;
          mesh.userData.editHandle = type;
          mesh.name = `EditHandle-${type}`;
          overlay.add(mesh);
        };
        mkHandle('move', centre.clone().addScaledVector(zDir, 0.35), 0x16a34a, 0.65);
        mkHandle('resize-e', centre.clone().addScaledVector(xDir, wFt / 2).addScaledVector(zDir, 0.35), 0x2563eb, 0.65);
        mkHandle('resize-n', centre.clone().add(new THREE.Vector3(0, hFt / 2, 0)).addScaledVector(zDir, 0.35), 0x2563eb, 0.65);
        mkHandle('push-pull', centre.clone().addScaledVector(zDir, Math.max(0.9, elementDepthFt(el) / 2 + 0.8)), 0xe11d9e, 0.75);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [selectedId, elements, ensureOverlay, clearOverlay, libraryDrag]);

  const hitElementId = useCallback((clientX: number, clientY: number): string | null => {
    const container = containerRef.current;
    const camera = activeCameraRef.current;
    const content = contentRef.current;
    if (!container || !camera || !content) return null;
    const rect = container.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(content.children, true).filter(
      (hit) => (hit.object as THREE.Mesh).isMesh && hit.object.name !== 'SiteGround'
    );
    const ids: string[] = [];
    for (const hit of hits) {
      let node: THREE.Object3D | null = hit.object;
      while (node && node !== content) {
        if (node.userData.elementId) { ids.push(node.userData.elementId as string); break; }
        node = node.parent;
      }
    }
    const sel = interactionPropsRef.current.selectedId;
    if (sel && ids.includes(sel)) return sel;
    return ids[0] ?? null;
  }, []);


  // --- SketchUp-style 3D editing + tape measure -------------------------
  const rayFromClient = useCallback((clientX: number, clientY: number) => {
    const container = containerRef.current;
    const camera = activeCameraRef.current;
    if (!container || !camera) return null;
    const rect = container.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    return ray;
  }, []);

  const snapValue = useCallback((value: number, targets: number[], tol = 6) => {
    let best = value;
    let guide: number | null = null;
    let bestD = tol + 1;
    for (const t of targets) {
      const d = Math.abs(value - t);
      if (d < bestD) { bestD = d; best = t; guide = t; }
    }
    return bestD <= tol ? { value: best, guide } : { value, guide: null };
  }, []);

  const inferenceTargets = useCallback((side: FacadeSide, excludeId: string) => {
    const m = propsRef.current.model;
    const sideWidthIn = side === 'front' || side === 'rear'
      ? m.plotWidthInches
      : (propsRef.current.sideWidthsFeet?.[side] ?? 30) * 12;
    const xT: number[] = [0, sideWidthIn / 2, sideWidthIn];
    const yT: number[] = [0, m.plinthTopInches, m.terraceLevelInches, m.parapetTopInches];
    for (const f of m.floors) yT.push(f.floorLevelInches, f.ceilingLevelInches, f.slabTopInches, f.floorLevelInches + 84);
    for (const o of propsRef.current.elements) {
      if ((o.side ?? 'front') !== side || o.id === excludeId) continue;
      xT.push(o.xInches, o.xInches + o.widthInches / 2, o.xInches + o.widthInches);
      yT.push(o.yInches, o.yInches + o.heightInches / 2, o.yInches + o.heightInches);
    }
    return { xT, yT, sideWidthIn };
  }, []);

  const showEditHud = useCallback((label: string, inches: number, kind: 'width' | 'height' | 'projection' | 'move') => {
    editKindRef.current = kind;
    setEditHud({ label, inches: Math.round(inches) });
    setEditDimText(String(Math.round(inches)));
  }, []);

  const drawTape = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (!tapeOverlayRef.current || tapeOverlayRef.current.parent !== scene) {
      const g = new THREE.Group();
      g.name = 'TapeMeasureOverlay';
      scene.add(g);
      tapeOverlayRef.current = g;
    }
    const g = tapeOverlayRef.current;
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const m = mesh.material as THREE.Material | undefined;
      if (m) m.dispose();
    });
    g.clear();
    const pts = tapePtsRef.current;
    for (const pt of pts) {
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 14, 10),
        new THREE.MeshBasicMaterial({ color: 0xe11d9e, depthTest: false })
      );
      marker.position.copy(pt);
      marker.renderOrder = 60;
      g.add(marker);
    }
    if (pts.length === 2) {
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0xe11d9e, depthTest: false })
      );
      line.renderOrder = 60;
      g.add(line);
      const distIn = pts[0].distanceTo(pts[1]) * 12;
      setTapeLabel(`Tape: ${formatInches(Math.round(distIn))} (${Math.round(distIn)} in) — click again for a new measure`);
    } else if (pts.length === 1) {
      setTapeLabel('Tape: first point set — click the second point');
    }
  }, []);

  const handleTapeClick = useCallback((clientX: number, clientY: number): boolean => {
    if (!tapeModeRef.current) return false;
    const ray = rayFromClient(clientX, clientY);
    const content = contentRef.current;
    if (!ray || !content) return true;
    const hits = ray.intersectObjects(content.children, true).filter(
      (h) => (h.object as THREE.Mesh).isMesh && h.object.name !== 'SiteGround'
    );
    let pt: THREE.Vector3 | null = hits[0]?.point ?? null;
    if (!pt) {
      const ground = new THREE.Vector3();
      if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ground)) pt = ground;
    }
    if (!pt) return true;
    if (tapePtsRef.current.length >= 2) tapePtsRef.current = [];
    tapePtsRef.current.push(pt.clone());
    drawTape();
    return true;
  }, [rayFromClient, drawTape]);

  const applyTypedDimension = useCallback(() => {
    const sel = interactionPropsRef.current.selectedId;
    const kind = editKindRef.current;
    if (!sel || !kind || kind === 'move') return;
    const text = editDimText.trim();
    let inches: number | null = null;
    const ftIn = text.match(/^(\d+(?:\.\d+)?)\s*'\s*(\d+(?:\.\d+)?)?\s*"?$/);
    const ftOnly = text.match(/^(\d+(?:\.\d+)?)\s*ft$/i);
    const plain = text.match(/^(\d+(?:\.\d+)?)\s*"?$/);
    if (ftIn) inches = Number(ftIn[1]) * 12 + Number(ftIn[2] ?? 0);
    else if (ftOnly) inches = Number(ftOnly[1]) * 12;
    else if (plain) inches = Number(plain[1]);
    if (inches === null || !Number.isFinite(inches)) return;
    const patch: Partial<FacadeElement> =
      kind === 'width' ? { widthInches: Math.max(6, Math.round(inches)) }
      : kind === 'height' ? { heightInches: Math.max(6, Math.round(inches)) }
      : { projectionInches: Math.max(0, Math.min(144, Math.round(inches))) };
    interactionPropsRef.current.onUpdateElement?.(sel, patch);
    showEditHud(kind === 'projection' ? 'Projection' : kind === 'width' ? 'Width' : 'Height', inches, kind);
  }, [editDimText, showEditHud]);

  const handleDragPointerDown = (e: React.PointerEvent) => {
    if (openMenu) setOpenMenu(null);
    pointerDownRef.current = { x: e.clientX, y: e.clientY };
    if (embedded || e.button !== 0) return;
    const { armedKind: armed, selectedId: sel } = interactionPropsRef.current;
    if (armed) return; // click-to-place handled on pointer-up
    if (handleTapeClick(e.clientX, e.clientY)) return;
    // Edit handles (move / resize / push-pull) win over element drag.
    if (sel && overlayRef.current) {
      const ray = rayFromClient(e.clientX, e.clientY);
      const handleHits = ray
        ? ray.intersectObjects(overlayRef.current.children, false).filter((h) => h.object.userData.editHandle)
        : [];
      if (handleHits.length > 0) {
        const el = propsRef.current.elements.find((o) => o.id === sel);
        if (el) {
          const type = handleHits[0].object.userData.editHandle as 'move' | 'resize-e' | 'resize-n' | 'push-pull';
          const pt = facadePoint(e.clientX, e.clientY, el.side ?? 'front');
          const content = contentRef.current;
          let group: THREE.Object3D | undefined;
          content?.traverse((c) => { if (c.userData.elementId === sel) group = c; });
          const q = group?.getWorldQuaternion(new THREE.Quaternion()) ?? new THREE.Quaternion();
          const normalWorld = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
          const handleWorld = handleHits[0].object.position.clone();
          interactionPropsRef.current.onBeginHistoryBatch?.();
          editDragRef.current = {
            type,
            id: sel,
            orig: { ...el },
            startXIn: pt?.xInches ?? el.xInches,
            startYIn: pt?.yInches ?? el.yInches,
            handleWorld,
            normalWorld,
            startT: null,
          };
          if (controlsRef.current) controlsRef.current.enabled = false;
          const projIn = el.projectionInches ?? elementDepthFt(el) * 12;
          if (type === 'resize-e') showEditHud('Width', el.widthInches, 'width');
          else if (type === 'resize-n') showEditHud('Height', el.heightInches, 'height');
          else if (type === 'push-pull') showEditHud('Projection', projIn, 'projection');
          else showEditHud('Move', el.xInches, 'move');
          return;
        }
      }
    }
    const hitId = hitElementId(e.clientX, e.clientY);
    if (!hitId) return;
    if (!moveModeRef.current && hitId !== sel) return; // click selects; drag selected / Move mode moves
    const el = propsRef.current.elements.find((o) => o.id === hitId);
    const pt = facadePoint(e.clientX, e.clientY, el?.side ?? 'front');
    const content = contentRef.current;
    if (!el || !pt || !content) return;
    let group: THREE.Object3D | undefined;
    content.traverse((c) => { if (c.userData.elementId === hitId) group = c; });
    if (!group) return;
    moveDragRef.current = {
      id: hitId,
      startXIn: pt.xInches,
      startYIn: pt.yInches,
      origXIn: el.xInches,
      origYIn: el.yInches,
      group,
      basePos: group.position.clone(),
      nextXIn: el.xInches,
      nextYIn: el.yInches,
      moved: false,
    };
    if (controlsRef.current) controlsRef.current.enabled = false;
  };

  const handleDragPointerMove = (e: React.PointerEvent) => {
    if (embedded) return;
    if (editDragRef.current || moveDragRef.current) markShadowsDirty();
    const edit = editDragRef.current;
    if (edit) {
      const el = propsRef.current.elements.find((o) => o.id === edit.id) ?? edit.orig;
      const side = el.side ?? 'front';
      const update = interactionPropsRef.current.onUpdateElement;
      if (edit.type === 'push-pull') {
        const ray = rayFromClient(e.clientX, e.clientY);
        if (!ray) return;
        // Closest point parameter along the normal line through the handle.
        const P0 = edit.handleWorld;
        const N = edit.normalWorld;
        const O = ray.ray.origin;
        const Dd = ray.ray.direction;
        const w0 = P0.clone().sub(O);
        const a = N.dot(N);
        const b = N.dot(Dd);
        const c = Dd.dot(Dd);
        const d = N.dot(w0);
        const ee = Dd.dot(w0);
        const denom = a * c - b * b;
        const t = denom > 1e-6 ? (b * ee - c * d) / denom : 0;
        if (edit.startT === null) edit.startT = t;
        const origProj = edit.orig.projectionInches ?? elementDepthFt(edit.orig) * 12;
        let proj = origProj + (t - edit.startT) * 12;
        const snapTargets = [0, 6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 72, 84, 96,
          ...propsRef.current.elements.filter((o) => o.id !== edit.id && o.projectionInches !== undefined).map((o) => o.projectionInches as number)];
        proj = snapValue(proj, snapTargets, 2).value;
        proj = Math.max(0, Math.min(144, Math.round(proj)));
        update?.(edit.id, { projectionInches: proj }, { skipHistory: true });
        showEditHud('Projection', proj, 'projection');
        return;
      }
      const pt = facadePoint(e.clientX, e.clientY, side);
      if (!pt) return;
      const { xT, yT, sideWidthIn } = inferenceTargets(side, edit.id);
      if (edit.type === 'resize-e') {
        let width = Math.max(6, Math.min(sideWidthIn - edit.orig.xInches, pt.xInches - edit.orig.xInches));
        const snapped = snapValue(edit.orig.xInches + width, xT);
        width = Math.max(6, Math.round(snapped.value - edit.orig.xInches));
        update?.(edit.id, { widthInches: width }, { skipHistory: true });
        showEditHud('Width', width, 'width');
        drawGhost(edit.orig.xInches, edit.orig.yInches, width, el.heightInches, snapped.guide !== null ? [snapped.guide] : [], [], 0.4, side);
      } else if (edit.type === 'resize-n') {
        let height = Math.max(6, pt.yInches - edit.orig.yInches);
        const snapped = snapValue(edit.orig.yInches + height, yT);
        height = Math.max(6, Math.round(snapped.value - edit.orig.yInches));
        update?.(edit.id, { heightInches: height }, { skipHistory: true });
        showEditHud('Height', height, 'height');
        drawGhost(edit.orig.xInches, edit.orig.yInches, el.widthInches, height, [], snapped.guide !== null ? [snapped.guide] : [], 0.4, side);
      } else {
        const rawX = edit.orig.xInches + (pt.xInches - edit.startXIn);
        const rawY = edit.orig.yInches + (pt.yInches - edit.startYIn);
        const snapped = snapToGuides(Math.round(rawX / 3) * 3, Math.round(rawY / 3) * 3, el.widthInches, el.heightInches, edit.id, side);
        update?.(edit.id, { xInches: snapped.xInches, yInches: snapped.yInches }, { skipHistory: true });
        showEditHud('Move', snapped.xInches, 'move');
        drawGhost(snapped.xInches, snapped.yInches, el.widthInches, el.heightInches, snapped.guideX, snapped.guideY, 0.4, side);
      }
      return;
    }
    const { armedKind: armed } = interactionPropsRef.current;
    const drag = moveDragRef.current;
    if (drag) {
      const el0 = propsRef.current.elements.find((o) => o.id === drag.id);
      const pt = facadePoint(e.clientX, e.clientY, el0?.side ?? 'front');
      if (!pt) return;
      const el = el0;
      if (!el) return;
      const rawX = drag.origXIn + (pt.xInches - drag.startXIn);
      const rawY = drag.origYIn + (pt.yInches - drag.startYIn);
      const elSide = el.side ?? 'front';
      const snapped = snapToGuides(
        Math.round(rawX / 3) * 3,
        Math.round(rawY / 3) * 3,
        el.widthInches,
        el.heightInches,
        drag.id,
        elSide
      );
      const elModel =
        elSide === 'front' || elSide === 'rear'
          ? propsRef.current.model
          : sideModelFor(
              propsRef.current.model,
              propsRef.current.sideWidthsFeet?.[elSide] ??
                buildingDepthFt(propsRef.current.model.plotWidthInches * IN, propsRef.current.sideWidthsFeet, propsRef.current.cornerSide)
            );
      const clamped = clampElementPosition(
        snapped.xInches,
        snapped.yInches,
        el.widthInches,
        el.heightInches,
        elModel,
        el.kind
      );
      drag.nextXIn = clamped.xInches;
      drag.nextYIn = clamped.yInches;
      drag.moved =
        drag.moved ||
        Math.abs(clamped.xInches - drag.origXIn) > 1 ||
        Math.abs(clamped.yInches - drag.origYIn) > 1;
      // Side groups are proper rotations (outside-v2): local +x is design
      // +x on Front, Left and Right alike.
      const localDx = (clamped.xInches - drag.origXIn) * IN;
      drag.group.position.set(
        drag.basePos.x + localDx,
        drag.basePos.y + (clamped.yInches - drag.origYIn) * IN,
        drag.basePos.z
      );
      drawGhost(
        clamped.xInches,
        clamped.yInches,
        el.widthInches,
        el.heightInches,
        snapped.guideX,
        snapped.guideY,
        0.4,
        elSide
      );
      return;
    }
    if (armed) {
      const result = placementAt(armed, e.clientX, e.clientY);
      if (!result) {
        armedPlacementRef.current = null;
        clearOverlay();
        return;
      }
      armedPlacementRef.current = result.placement;
      const p = result.placement;
      drawGhost(p.xInches, p.yInches, p.widthInches, p.heightInches, result.guideX, result.guideY, 1.2, p.side ?? 'front');
    }
  };

  const handleDragPointerCancel = () => {
    if (moveDragRef.current) {
      moveDragRef.current.group.position.copy(moveDragRef.current.basePos);
      moveDragRef.current = null;
    }
    editDragRef.current = null;
    clearOverlay();
    if (controlsRef.current) controlsRef.current.enabled = !moveModeRef.current;
    pointerDownRef.current = null;
    markShadowsDirty();
  };

  const handleDragPointerUp = (e: React.PointerEvent) => {
    if (editDragRef.current) {
      editDragRef.current = null;
      if (controlsRef.current) controlsRef.current.enabled = true;
      pointerDownRef.current = null;
      return;
    }
    const down = pointerDownRef.current;
    const drag = moveDragRef.current;
    if (drag) {
      moveDragRef.current = null;
      if (controlsRef.current) controlsRef.current.enabled = true;
      clearOverlay();
      if (drag.moved) {
        interactionPropsRef.current.onMoveElement?.(drag.id, drag.nextXIn, drag.nextYIn);
      } else {
        drag.group.position.copy(drag.basePos);
        interactionPropsRef.current.onSelectElement?.(drag.id);
      }
      pointerDownRef.current = null;
      return;
    }
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
    // Double-tap zoom (touch): one step in, centred on the view target.
    if (e.pointerType !== 'mouse' && !interactionPropsRef.current.armedKind) {
      const now = performance.now();
      const last = lastTapRef.current;
      if (last && now - last.time < 350 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 48) {
        lastTapRef.current = null;
        handleZoomStep(1);
        return;
      }
      lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
    }
    const { armedKind: armed } = interactionPropsRef.current;
    if (armed) {
      const result = placementAt(armed, e.clientX, e.clientY);
      const placement = result?.placement ?? armedPlacementRef.current;
      if (placement) {
        clearOverlay();
        armedPlacementRef.current = null;
        interactionPropsRef.current.onPlaceElement?.(placement);
      }
      return;
    }
    // Plain click: select element (or clear selection on empty space).
    // SketchUp Look group select below still runs for its label/box.
    if (!embedded && interactionPropsRef.current.onSelectElement) {
      const hitId = hitElementId(e.clientX, e.clientY);
      interactionPropsRef.current.onSelectElement(hitId);
    }
  };

  useEffect(() => {
    if (controlsRef.current) controlsRef.current.enabled = !moveMode;
  }, [moveMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (interactionPropsRef.current.armedKind) {
        armedPlacementRef.current = null;
        clearOverlay();
        interactionPropsRef.current.onCancelArm?.();
      } else if (tapeModeRef.current) {
        setTapeMode(false);
        tapePtsRef.current = [];
        setTapeLabel('');
        drawTape();
      } else if (moveModeRef.current) {
        setMoveMode(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [clearOverlay, drawTape]);

  // SketchUp-style click select: click (not drag) an element in
  // SketchUp Look to select its named group with a blue bounding box.
  const handleSuPointerUp = (e: React.PointerEvent) => {
    const down = pointerDownRef.current;
    pointerDownRef.current = null;
    if (!sketchUpLookRef.current || !down) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
    const container = containerRef.current;
    const camera = activeCameraRef.current;
    const content = contentRef.current;
    const scene = sceneRef.current;
    if (!container || !camera || !content || !scene) return;
    const rect = container.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(content.children, true).filter(
      (h) => (h.object as THREE.Mesh).isMesh && h.object.name !== 'SiteGround'
    );
    if (suSelectionRef.current) {
      scene.remove(suSelectionRef.current);
      suSelectionRef.current.geometry.dispose();
      (suSelectionRef.current.material as THREE.Material).dispose();
      suSelectionRef.current = null;
    }
    if (hits.length === 0) { setSelectedGroup(null); return; }
    let node: THREE.Object3D | null = hits[0].object;
    let groupNode: THREE.Object3D = hits[0].object;
    while (node && node !== content) {
      if (node.name && /^(Door|Window|Balcony|Cladding|Structure|Extra|Gate|Compound|Trees|Planters|Parapet|Floor|Site|Detail|Plinth|Terrace)_/.test(node.name)) {
        groupNode = node;
        break;
      }
      node = node.parent;
    }
    const helper = new THREE.BoxHelper(groupNode, 0x1d6feb);
    (helper.material as THREE.Material).depthTest = false;
    helper.renderOrder = 30;
    scene.add(helper);
    suSelectionRef.current = helper;
    setSelectedGroup(groupNode.name || hits[0].object.name || 'Element');
  };

  return (
    <div
      ref={containerRef}
      className={
        embedded
          ? 'relative w-full h-full bg-[#EDF0F3] overflow-hidden touch-none overscroll-none'
          : 'absolute inset-0 z-30 bg-[#EDF0F3] overflow-hidden touch-none overscroll-none'
      }
      onPointerDownCapture={handleDragPointerDown}
      onPointerMove={handleDragPointerMove}
      onPointerUp={(e) => { handleDragPointerUp(e); handleSuPointerUp(e); }}
      onPointerCancel={handleDragPointerCancel}
      data-testid="three-d-preview"
      data-sheet-render={sheetRenderMode ?? ''}
      data-sheet-camera={sheetRenderMode ? sheetCamera : ''}
      data-ao-enabled={(aoEnabled ?? aoOn) ? 'on' : 'off'}
      data-ao-effective={aoEffective ? 'on' : 'off'}
      data-ao-mode={aoModeEffective}
      data-hdri={hdriEffective ? 'on' : 'off'}
      role="region"
      aria-label="3D preview"
    >
      {/* HUD (hidden when embedded in the Detailing Sheet) */}
      {!embedded && (
      <>
      <div title="Drag to orbit · Scroll to zoom · Drag library items onto front/side wall · SketchUp: download .skp then Import → My Device" className={`absolute bottom-3 left-3 max-w-[46%] sm:max-w-[300px] rounded-md bg-white/85 backdrop-blur border border-slate-200 shadow-sm px-2.5 py-1.5 pointer-events-none ${(tapeMode || editHud) ? "max-sm:hidden" : ""}`}>
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
          <Box className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
          <span>3D Preview</span>
        </div>
        <p className="mt-0.5 text-[11px] text-slate-500">
          {preset === 'ortho'
            ? `${SIDE_LABEL[activeSide]} Ortho · Exact Colour 1:1 · Right-drag to pan · Scroll to zoom`
            : 'Drag to orbit · Scroll to zoom'}{' '}
          ·{' '}
          <span className="font-mono tabular-nums text-slate-700">
            Az {Math.round(hud.az)}° · El {Math.round(hud.el)}° ·{' '}
            {hud.zoom.toFixed(1)}×{fps > 0 ? ` · ${fps} fps` : ''}
          </span>
        </p>
        <p className="text-[11px] text-slate-500">
          {model.buildingCode} ·{' '}
          <span className="font-mono tabular-nums">
            Front {formatFeetToFeetInches(model.plotWidthFeet)} × {SIDE_LABEL[cornerSide]}{' '}
            {formatFeetToFeetInches(sideWidthsFeet?.[cornerSide] ?? buildingDepthFt(model.plotWidthFeet, sideWidthsFeet, cornerSide))} ×{' '}
            {formatInches(model.totalHeightInches)} H
          </span>{' '}
          · {elements.length} {elements.length === 1 ? 'element' : 'elements'}
        </p>
        {sketchUpLook && (
          <p className="text-[11px] font-medium text-[#1D4ED8] max-w-[330px]">
            SketchUp Look · click an element to select its group
            {selectedGroup ? ` · Selected: ${selectedGroup}` : ''}
          </p>
        )}
        {armedKind && (
          <p className="text-[11px] font-semibold text-[#1D4ED8] max-w-[330px]">
            Placing: {getElementDefinition(armedKind).name} — click the wall
            to place, Esc to cancel
          </p>
        )}
        {selectedId && !armedKind && (
          <p className="text-[11px] font-medium text-slate-700 max-w-[330px]">
            Selected: {(() => { const el = elements.find((o) => o.id === selectedId); return el ? getElementDefinition(el.kind).name : ''; })()} · green = move, blue = resize, pink = push-pull depth
          </p>
        )}
      </div>

      {/* Organized 3D toolbar: View / Look / Tools / Download */}
      <div
        className="absolute top-3 right-3 z-40 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center justify-end gap-1.5"
        onPointerDown={(e) => e.stopPropagation()}
        data-testid="three-d-toolbar"
      >
        {([
          { id: 'view' as const, label: `View · ${CAMERA_PRESETS[preset].label}`, icon: Camera },
          { id: 'look' as const, label: `Look · ${sketchUpLook ? 'SketchUp' : exactMode ? 'Exact Colour' : 'Premium'}`, icon: Palette },
          { id: 'tools' as const, label: `Tools${moveMode || tapeMode || vendorPanelOpen ? ' ●' : ''}`, icon: Wrench },
          { id: 'download' as const, label: 'Download', icon: Download },
        ]).map(({ id, label, icon: Icon }) => (
          <div key={id} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={openMenu === id}
              aria-label={`${label} menu`}
              onClick={() => setOpenMenu(openMenu === id ? null : id)}
              className={`h-9 px-2.5 sm:px-3 rounded-lg border shadow-sm inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                openMenu === id
                  ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                  : 'bg-white/95 border-slate-200 text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{label}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${openMenu === id ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {openMenu === id && (
              <div
                role="menu"
                aria-label={`${id} options`}
                className="absolute right-0 top-11 w-60 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
              >
                <p className="border-b border-slate-100 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {id === 'view' ? 'Camera view' : id === 'look' ? 'Look / style' : id === 'tools' ? 'Edit & tools' : 'Download / export'}
                </p>
                <div className="p-1.5">
                  {id === 'view' && (Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((viewId) => (
                    <button key={viewId} type="button" role="menuitemradio" aria-checked={preset === viewId}
                      aria-label={`${CAMERA_PRESETS[viewId].label} camera view`}
                      onClick={() => { goPreset(viewId); setOpenMenu(null); }}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium ${preset === viewId ? 'bg-blue-50 text-[#1D4ED8]' : 'text-slate-700 hover:bg-slate-50'}`}>
                      <span>{CAMERA_PRESETS[viewId].label}{viewId === 'ortho' ? ' — exact 1:1 elevation' : viewId === 'corner' ? ' — hero corner' : viewId === 'front' ? ' — straight front' : ' — from above'}</span>
                      {preset === viewId && <Check className="w-4 h-4" aria-hidden="true" />}
                    </button>
                  ))}
                  {id === 'view' && <p className="px-3 py-2 text-[11px] leading-snug text-slate-500">Rear: choose the Rear Elevation tab, then Corner / Front here.</p>}

                  {id === 'look' && (<>
                    <button type="button" role="menuitemradio" aria-checked={!exactMode && !sketchUpLook}
                      onClick={() => { if (match2d) setMatch2d(false); if (sketchUpLook) setSketchUpLook(false); setOpenMenu(null); }}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium ${!exactMode && !sketchUpLook ? 'bg-blue-50 text-[#1D4ED8]' : 'text-slate-700 hover:bg-slate-50'}`}>
                      <span>Premium realistic</span>{!exactMode && !sketchUpLook && <Check className="w-4 h-4" />}
                    </button>
                    <button type="button" role="menuitemcheckbox" aria-checked={exactMode} aria-label="Toggle Exact Colour mode"
                      title="Exact Colour: flat unlit exact 2D hex, no lighting/shadow/tone-mapping shift"
                      onClick={() => { setMatch2d((v) => !v); setOpenMenu(null); }}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium ${exactMode ? 'bg-blue-50 text-[#1D4ED8]' : 'text-slate-700 hover:bg-slate-50'}`}>
                      <span>Exact Colour</span>{exactMode && <Check className="w-4 h-4" />}
                    </button>
                    <button type="button" role="menuitemcheckbox" aria-checked={sketchUpLook} aria-label="Toggle SketchUp Look"
                      title="SketchUp Look: crisp edges, flat shading, styles, grid and dimensions"
                      onClick={() => setSketchUpLook((v) => !v)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium ${sketchUpLook ? 'bg-blue-50 text-[#1D4ED8]' : 'text-slate-700 hover:bg-slate-50'}`}>
                      <span>SketchUp Look</span>{sketchUpLook && <Check className="w-4 h-4" />}
                    </button>
                    <button type="button" role="menuitemcheckbox" aria-checked={aoEnabled ?? aoOn} aria-label="Toggle AO depth (ambient occlusion)"
                      title="AO depth: N8AO contact shading in recesses, soffits and reveals (SMAA output). Suspended in Exact Colour / SketchUp / Hand-Rendered looks."
                      onClick={() => setAoOn((v) => !v)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium ${(aoEnabled ?? aoOn) ? 'bg-blue-50 text-[#1D4ED8]' : 'text-slate-700 hover:bg-slate-50'}`}>
                      <span>AO depth{exactMode || sketchUpLook || studioMode === 'hand-rendered-3d' ? ' (paused in this look)' : ''}</span>{(aoEnabled ?? aoOn) && <Check className="w-4 h-4" />}
                    </button>
                    <div className="flex items-center gap-1.5 px-1.5 py-1" role="group" aria-label="AO engine">
                      {([
                        { id: 'n8ao' as const, label: 'N8AO' },
                        { id: 'gtao' as const, label: 'GTAO' },
                      ]).map(({ id, label }) => (
                        <button key={id} type="button" role="menuitemradio" aria-checked={aoModeEffective === id}
                          aria-label={`AO engine ${label}`}
                          title={id === 'n8ao'
                            ? 'N8AO: smooth contact shading with temporal accumulation (default)'
                            : 'GTAO: ground-truth horizon AO, cleaner recess silhouettes, no accumulation'}
                          onClick={() => { setAoMode(id); storeAoMode(id); }}
                          className={`h-8 flex-1 rounded-lg border text-[11px] font-semibold ${aoModeEffective === id ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
                          {label}
                        </button>
                      ))}
                    </div>
                    <button type="button" role="menuitemcheckbox" aria-checked={hdriEffective} aria-label="Toggle HDRI sky reflections"
                      title="HDRI sky: own procedural sky environment (sun, clouds, horizon) reflected in glass and metal. Background colours unchanged. Off = plain room environment."
                      onClick={() => { setHdriOn((v) => { storeHdriEnabled(!v); return !v; }); }}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium ${hdriEffective ? 'bg-blue-50 text-[#1D4ED8]' : 'text-slate-700 hover:bg-slate-50'}`}>
                      <span>HDRI sky reflections</span>{hdriEffective && <Check className="w-4 h-4" />}
                    </button>
                    {sketchUpLook && (
                      <label className="block px-3 py-2 text-[11px] font-medium text-slate-600">SketchUp style
                        <select aria-label="SketchUp style" value={suStyle}
                          onChange={(e) => setSuStyle(e.target.value as typeof suStyle)}
                          className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700">
                          <option value="textures">Shaded with Textures</option>
                          <option value="shaded">Shaded</option>
                          <option value="hidden">Hidden Line</option>
                          <option value="mono">Monochrome</option>
                        </select>
                      </label>
                    )}
                  </>)}

                  {id === 'tools' && (<>
                    <button type="button" role="menuitemcheckbox" aria-checked={moveMode} aria-label="Toggle move elements in 3D"
                      onClick={() => { setMoveMode((v) => !v); setOpenMenu(null); }}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium ${moveMode ? 'bg-blue-50 text-[#1D4ED8]' : 'text-slate-700 hover:bg-slate-50'}`}>
                      <span>Move in 3D</span>{moveMode && <Check className="w-4 h-4" />}
                    </button>
                    <button type="button" role="menuitemcheckbox" aria-checked={tapeMode} aria-label="Toggle tape measure in 3D"
                      onClick={() => { setTapeMode((v) => !v); tapePtsRef.current = []; setTapeLabel(''); drawTape(); setOpenMenu(null); }}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium ${tapeMode ? 'bg-pink-50 text-[#C2188B]' : 'text-slate-700 hover:bg-slate-50'}`}>
                      <span>Tape measure</span>{tapeMode && <Check className="w-4 h-4" />}
                    </button>
                    <button type="button" role="menuitemcheckbox" aria-checked={vendorPanelOpen} aria-label="Upload your own vendor photo texture"
                      onClick={() => { setVendorPanelOpen((v) => !v); setOpenMenu(null); }}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium ${vendorPanelOpen ? 'bg-blue-50 text-[#1D4ED8]' : 'text-slate-700 hover:bg-slate-50'}`}>
                      <span className="inline-flex items-center gap-2"><Upload className="w-3.5 h-3.5" />Vendor texture</span>{vendorPanelOpen && <Check className="w-4 h-4" />}
                    </button>
                    <div className="my-1 border-t border-slate-100" />
                    <div className="flex items-center gap-1.5 px-1.5 py-1">
                      {([-1, 1] as const).map((dir) => (
                        <button key={dir} type="button" data-zoom-3d={dir}
                          aria-label={dir > 0 ? 'Zoom in 3D view' : 'Zoom out 3D view'}
                          onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleZoomStep(dir); }}
                          className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50">
                          {dir > 0 ? <ZoomIn className="w-4 h-4" /> : <ZoomOut className="w-4 h-4" />}
                          {dir > 0 ? 'Zoom in' : 'Zoom out'}
                        </button>
                      ))}
                    </div>
                    <button type="button" aria-label="Reset 3D view"
                      onClick={() => { goPreset('corner'); setOpenMenu(null); }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-50">
                      <RotateCcw className="w-3.5 h-3.5" />Reset view
                    </button>
                  </>)}

                  {id === 'download' && (<>
                    <button type="button" onClick={() => { download4K(); setOpenMenu(null); }} disabled={rendering4k} aria-label="Download 4K render"
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
                      <span>4K PNG image</span><Download className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                    <div className="my-1 border-t border-slate-100" />
                    <button type="button" onClick={() => { openRenderMode(); setOpenMenu(null); }} aria-label="Open path-traced render mode"
                      className="flex w-full items-center justify-between rounded-lg bg-[#1D4ED8] px-3 py-2.5 text-left text-xs font-semibold text-white hover:bg-[#1E40AF]">
                      <span className="inline-flex items-center gap-2"><Sparkles className="w-3.5 h-3.5" />Render</span>
                      <span className="text-[10px] font-medium text-blue-100">path-traced</span>
                    </button>
                  </>)}
                </div>
              </div>
            )}
          </div>
        ))}
        <button type="button" onClick={onClose} aria-label="Back to 2D editor"
          className="h-9 px-3 rounded-lg bg-[#1D4ED8] text-[11px] sm:text-xs font-semibold text-white shadow-sm hover:bg-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]">
          Back to 2D
        </button>
      </div>

      <ArchThreeStudioToolbar
        studioMode={studioMode}
        activeCamera={archCamera}
        onChangeStudioMode={(nextMode) => {
          if (nextMode !== 'standard') {
            if (match2d) setMatch2d(false);
            if (sketchUpLook) setSketchUpLook(false);
            if (presetRef.current === 'ortho') {
              presetRef.current = 'corner';
              setPreset('corner');
            }
          }
          setStudioMode(nextMode);
          const cam = perspectiveCameraRef.current;
          const controls = controlsRef.current;
          const renderer = rendererRef.current;
          if (!cam || !controls || !renderer) return;
          const pairedCam: ArchCameraPreset =
            nextMode === 'sketchup-clay'
              ? 'clay-ortho-front'
              : nextMode === 'hand-rendered-3d'
                ? 'hand-1pt-front'
                : 'corner-3d';
          setArchCamera(pairedCam);
          activeCameraRef.current = cam;
          const W = model.plotWidthInches * IN;
          const D = buildingDepthFt(W, sideWidthsFeet, cornerSide);
          applyArchCameraPreset(
            cam,
            controls,
            pairedCam,
            model,
            D,
            renderer.domElement.clientWidth,
            renderer.domElement.clientHeight,
            cornerSide
          );
          updateHud();
        }}
        onSelectCamera={(camPreset) => {
          setArchCamera(camPreset);
          const cam = perspectiveCameraRef.current;
          const controls = controlsRef.current;
          const renderer = rendererRef.current;
          if (!cam || !controls || !renderer) return;
          activeCameraRef.current = cam;
          const W = model.plotWidthInches * IN;
          const D = buildingDepthFt(W, sideWidthsFeet, cornerSide);
          applyArchCameraPreset(
            cam,
            controls,
            camPreset,
            model,
            D,
            renderer.domElement.clientWidth,
            renderer.domElement.clientHeight,
            cornerSide
          );
          updateHud();
        }}
        onExportStudioPng={() => {
          const renderer = rendererRef.current;
          const scene = sceneRef.current;
          const cam = activeCameraRef.current;
          if (!renderer || !scene || !cam) return;
          exportArchStudioPng({
            webglCanvas: renderer.domElement,
            mode: studioMode,
            fileBase: `facade-${model.buildingCode.toLowerCase()}`,
            renderNow: () => {
              updateFenestraShared(cam, fenestraWarmRef.current);
              renderer.shadowMap.needsUpdate = true;
              if (aoEffectiveRef.current && !aoFailedRef.current && aoComposerRef.current) {
                aoComposerRef.current.setCamera(cam);
                aoComposerRef.current.render(skyMaterialRef.current);
              } else renderer.render(scene, cam);
            },
            includeTitleBlock: studioMode === 'hand-rendered-3d',
          });
        }}
      />
      </>
      )}


      {!embedded && (editHud || tapeLabel || tapeMode) && (
        <div className="absolute bottom-3 left-1/2 z-40 -translate-x-1/2 rounded-md bg-white/95 border border-slate-200 shadow-lg px-3 py-2 flex items-center gap-2 max-w-[94%]">
          {tapeMode ? (
            <span className="text-[11px] font-medium text-slate-700">{tapeLabel || 'Tape: click the first point'}</span>
          ) : editHud ? (
            <>
              <span className="text-[11px] font-semibold text-slate-800 whitespace-nowrap">
                {editHud.label}: {formatInches(editHud.inches)}
              </span>
              {editKindRef.current !== 'move' && (
                <>
                  <input
                    aria-label="Type exact dimension in inches or feet-inches"
                    value={editDimText}
                    onChange={(e) => setEditDimText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') applyTypedDimension(); e.stopPropagation(); }}
                    onPointerDown={(e) => e.stopPropagation()}
                    className="w-20 h-7 rounded border border-slate-300 px-1.5 text-[11px] font-mono"
                  />
                  <button type="button" onClick={applyTypedDimension}
                    className="h-7 px-2 rounded bg-[#1D4ED8] text-[11px] font-medium text-white hover:bg-[#1E40AF]">
                    Set exact
                  </button>
                  <span className="hidden sm:inline text-[10px] text-slate-500">inches or feet-inches</span>
                </>
              )}
            </>
          ) : null}
        </div>
      )}

      {/* Vendor photo texture panel (local only, IndexedDB) */}
      {!embedded && vendorPanelOpen && (
        <div className="absolute left-3 top-28 z-40 w-72 rounded-md bg-white/95 border border-slate-200 shadow-lg p-3 text-slate-800">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold">Your vendor photo texture</p>
            <button type="button" aria-label="Close vendor texture panel" onClick={() => setVendorPanelOpen(false)}
              className="w-6 h-6 inline-flex items-center justify-center rounded hover:bg-slate-100">
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Upload your own vendor photo for one material slot. It replaces the
            built-in finish in Corner view and GLB export. It is saved inside
            the project file, so it travels with the design — no account needed. Front Ortho stays flat Exact Colour hex.
          </p>
          <label className="mt-2 block text-[11px] font-medium text-slate-600">Material slot</label>
          <select value={vendorSlot} onChange={(e) => setVendorSlot(e.target.value)}
            className="mt-0.5 w-full h-8 rounded border border-slate-300 bg-white px-2 text-xs">
            {VENDOR_SLOTS.map((v) => (
              <option key={v.id} value={v.id}>{v.label}</option>
            ))}
          </select>
          <label className="mt-2 block text-[11px] font-medium text-slate-600">
            Photo tile size: {vendorTileFt} ft across one repeat
          </label>
          <input type="range" min={1} max={12} step={0.5} value={vendorTileFt}
            onChange={(e) => setVendorTileFt(Number(e.target.value))} className="w-full" />
          <label className="mt-1 block text-[11px] font-medium text-slate-600">Rotation</label>
          <select value={vendorRotation} onChange={(e) => setVendorRotation(Number(e.target.value))}
            className="mt-0.5 w-full h-8 rounded border border-slate-300 bg-white px-2 text-xs">
            {[0, 90, 180, 270].map((d) => <option key={d} value={d}>{d}°</option>)}
          </select>
          <label className="mt-2 block text-[11px] font-medium text-slate-600">
            Roughness: {vendorRoughness.toFixed(2)} (low = polished, high = matt)
          </label>
          <input type="range" min={0.1} max={1} step={0.05} value={vendorRoughness}
            onChange={(e) => setVendorRoughness(Number(e.target.value))} className="w-full" />
          <label className="mt-2 flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-[#1D4ED8] text-xs font-medium text-white hover:bg-[#1E40AF]">
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Upload vendor photo
            <input type="file" accept="image/*" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleVendorFile(f); e.target.value = ''; }} />
          </label>
          <div className="mt-2 flex gap-1.5">
            <button type="button" onClick={() => void applyVendorSettings()}
              className="h-8 flex-1 rounded-md border border-slate-300 bg-white text-[11px] font-medium hover:bg-slate-50">
              Apply tile / rotation / roughness
            </button>
            <button type="button" onClick={() => void clearVendorSlot()}
              className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-[11px] font-medium hover:bg-slate-50">
              Clear slot
            </button>
          </div>
          {vendorStatus && <p className="mt-2 text-[11px] text-slate-600">{vendorStatus}</p>}
        </div>
      )}

      {sheetRenderMode === 'pathtraced' && !sheetPathReady && (
        <div
          className="absolute left-1/2 top-3 z-40 -translate-x-1/2 rounded-md bg-slate-900/85 px-3 py-1.5 text-xs font-medium text-white"
          role="status"
          data-testid="sheet-pathtracer-preparing"
        >
          Preparing Path Traced…
        </div>
      )}
      {sheetRenderMode === 'pathtraced' &&
        sheetPathReady &&
        contentRef.current &&
        perspectiveCameraRef.current &&
        controlsRef.current && (
          <React.Suspense
            fallback={
              <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-900 text-sm text-white" role="status">
                Loading path tracer…
              </div>
            }
          >
            <RenderMode
              key={`sheet-${activeSide}-${sheetCamera}`}
              variant="sheet"
              sheetCamera={sheetCamera}
              sheetSideLabel={SIDE_LABEL[activeSide]}
              content={contentRef.current}
              model={model}
              liveCamera={perspectiveCameraRef.current}
              liveOrthoCamera={orthoCameraRef.current}
              liveTarget={controlsRef.current.target}
              extraObjects={[
                sceneRef.current?.getObjectByName('SheetBackdrop'),
                sceneRef.current?.getObjectByName('SheetVegetationBillboards'),
                sceneRef.current?.getObjectByName('SheetGroundLine'),
              ].filter((o): o is THREE.Object3D => Boolean(o))}
              skyColors={
                skyMaterialRef.current
                  ? {
                      top: `#${(skyMaterialRef.current.uniforms.top.value as THREE.Color).getHexString()}`,
                      mid: `#${(skyMaterialRef.current.uniforms.mid.value as THREE.Color).getHexString()}`,
                      bot: `#${(skyMaterialRef.current.uniforms.bot.value as THREE.Color).getHexString()}`,
                    }
                  : undefined
              }
              sunPosition={sunRef.current?.position.clone() ?? null}
              fileBase={sheetFileBase || 'facade'}
              onClose={onSheetRasterFallback ?? onClose}
              onRasterFallback={onSheetRasterFallback ?? onClose}
            />
          </React.Suspense>
        )}
      {renderModeOpen && contentRef.current && perspectiveCameraRef.current && controlsRef.current && (
        <React.Suspense fallback={<div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-900 text-sm text-white" role="status">Loading render engine…</div>}>
<RenderMode
          content={contentRef.current}
          model={model}
          liveCamera={perspectiveCameraRef.current}
          liveTarget={controlsRef.current.target}
          fileBase={(glbFileName || 'facade-3d').replace(/\.glb$/i, '')}
          onClose={closeRenderMode}
          onRasterFallback={renderModeRasterFallback}
        />
        </React.Suspense>
      )}
    </div>
  );
}
