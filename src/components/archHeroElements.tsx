/**
 * Redesigned Architectural Hero Elements (2D Live Studio Quality)
 * Gemini Phase 2, adapted to live ids ('photoreal-daylight').
 * Replaces flat CAD linework on the highest-impact residential facade
 * elements; returns null for other kinds / curved windows+doors so
 * ElevationCanvas falls back to ElementDrawing.
 */
import type { ReactNode } from 'react';
import {
  ArchSunSettings,
  DEFAULT_SUN_SETTINGS,
  RenderFinish2D,
  getFinishTokens,
  getLightingTokens,
  quadPoints,
} from '../lib/archDepthEngine';
import { ArchBalconyPlanterFoliage } from '../lib/archPlantsSvg';
import { archSvgId, archSvgUrl } from '../lib/archMaterialsSvg';
import { isDarkHex } from '../lib/colors';
import { REF9_KINDS, Ref9ElementSvg } from './archRef9Svg';
import {
  AcOutdoorUnitSvg,
  CurtainInteriorSvg,
  DeepRevealWindowSvg,
  stage5Palette,
} from './archStage5Svg';
import {
  DoorStyle,
  FacadeElement,
  WindowBorderStyle,
  WindowStyle,
  clampDivisions,
} from '../lib/elements';

export interface HeroRenderCtx {
  /** Per-canvas SVG def-id namespacer (duplicate-ID fix). */
  uid: (id: string) => string;
  el: FacadeElement;
  x: number;
  y: number;
  width: number;
  height: number;
  pxPerInch: number;
  color: string;
  mode: RenderFinish2D;
  sunSettings: ArchSunSettings;
}

function resolveFrameColor(raw: string, mode: RenderFinish2D, fallback = '#262B32'): string {
  if (mode === 'sketchup-clay') return '#4E545E';
  const up = (raw || '').toUpperCase();
  if (!up || up === '#FFFFFF' || up === '#F3EDE0' || up === '#F5EFE2') return fallback;
  return raw;
}

function ArchGlassPane({
  x, y, w, h, mode, sunSettings, uid, showDrapes = true, isTransom = false,
  suppressSheen = false,
}: {
  x: number; y: number; w: number; h: number;
  mode: RenderFinish2D; sunSettings: ArchSunSettings;
  uid: (id: string) => string;
  showDrapes?: boolean; isTransom?: boolean;
  /** Staircase glazing: no specular sheen strokes in any mode. */
  suppressSheen?: boolean;
}) {
  if (w <= 1 || h <= 1) return null;
  const isClay = mode === 'sketchup-clay';
  const isPhoto = mode === 'photoreal-daylight';
  const light = getLightingTokens(sunSettings.lightingMode);
  const isWarmLit = !isClay && light.interiorGlowOpacity > 0.2;
  const isWater = mode === 'watercolor-sheet';
  const baseGlassFill = isClay ? '#767D87' : isWarmLit ? '#493D30' : isWater ? '#9A9384' : isPhoto ? '#3D4A55' : '#3A4149';
  const drapeW = Math.min(w * 0.24, Math.max(3, w * 0.18));
  const showSheen = !isClay && !suppressSheen;
  const showTicks =
    showSheen &&
    (mode === 'architectural-ink' || mode === 'hand-rendered' || mode === 'warm-marker');
  return (
    <g pointerEvents="none" data-arch-glazing="4-layer">
      {/* Layer 1: interior room depth */}
      <rect x={x} y={y} width={w} height={h} fill={baseGlassFill} />
      <rect x={x} y={y} width={w} height={h}
        fill={archSvgUrl(uid, isClay ? 'arch-clay-glass' : isWarmLit ? 'arch-glass-room-warm' : 'arch-glass-room-depth')}
        fillOpacity={isClay ? 0.72 : isWarmLit ? light.interiorGlowOpacity : isWater ? 0.42 : 0.82} />
      {/* Layer 2: low-E sky tint */}
      {!isClay && !isWarmLit && (
        <rect x={x} y={y} width={w} height={h} fill={archSvgUrl(uid, 'arch-glass-sky-tint')} fillOpacity={0.8} />
      )}
      {!isClay && showDrapes && !isTransom && w >= 12 && h >= 18 && (
        <g opacity={isWarmLit ? 0.24 : 0.15}>
          {[0, 0.34, 0.68].map((f, idx) => (
            <rect key={`drp-l-${idx}`} x={x + f * drapeW} y={y} width={drapeW * 0.28} height={h}
              fill={idx % 2 === 0 ? '#F4F1E8' : '#252B31'} />
          ))}
          {[0, 0.34, 0.68].map((f, idx) => (
            <rect key={`drp-r-${idx}`} x={x + w - drapeW + f * drapeW} y={y} width={drapeW * 0.28} height={h}
              fill={idx % 2 === 0 ? '#252B31' : '#F4F1E8'} />
          ))}
        </g>
      )}
      {/* Layer 3: specular reflection + CAD glass ticks.
          Never in Clay, never on staircase glazing. */}
      {showSheen && w >= 8 && h >= 8 && (
        <>
          <polygon points={quadPoints(x + w * 0.10, y, x + w * 0.30, y, x + w * 0.10, y + h, x, y + h)}
            fill="#FFFFFF" fillOpacity={isPhoto ? 0.10 : isWater ? 0.20 : 0.08} />
          <polygon points={quadPoints(x+w*0.55,y,x+w*0.72,y,x+w*0.42,y+h,x+w*0.28,y+h)} fill="#FFFFFF" fillOpacity={isWater?0.16:0.12} />
        </>
      )}
      {showTicks && w >= 14 && h >= 14 && (
        <g stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={1.1}>
          <line x1={x + w * 0.68} y1={y + h * 0.32} x2={x + w * 0.78} y2={y + h * 0.22} />
          <line x1={x + w * 0.73} y1={y + h * 0.37} x2={x + w * 0.83} y2={y + h * 0.27} />
        </g>
      )}
      {/* Sky band / ground bounce (matte in Clay, no sheen strokes) */}
      {!isWarmLit && <rect x={x} y={y} width={w} height={h*0.42} fill={isClay?'#C9CED6':isWater?'#D8D2C2':'#AFC6D8'} fillOpacity={isClay?0.34:isWater?0.42:0.30} />}
      {!isWarmLit && <rect x={x} y={y+h*0.72} width={w} height={h*0.28} fill={isClay?'#E8EAEE':'#C8B294'} fillOpacity={isClay?0.38:0.20} />}
      {/* Layer 4: inner frame cast shadow */}
      <rect x={x} y={y} width={w} height={Math.min(8, h * 0.18)} fill={archSvgUrl(uid, 'arch-ao-top')} fillOpacity={0.85} />
      <rect x={x} y={y} width={Math.min(5, w * 0.14)} height={h} fill={archSvgUrl(uid, 'arch-ao-left')} fillOpacity={0.5} />
    </g>
  );
}

// 1. HERO WINDOWS & VERTICAL GLAZING GRIDS
function renderHeroWindow(ctx: HeroRenderCtx): ReactNode {
  const { el, x, y, width, height, pxPerInch, color, mode, sunSettings } = ctx;
  const tokens = getFinishTokens(mode);
  const isClay = tokens.monochromeClay;
  const winStyle = (el.style as WindowStyle | undefined) ?? 'standard';
  const borderStyle: WindowBorderStyle = el.borderStyle ?? 'minimal';
  if (winStyle === 'circular' || winStyle === 'arch') return null;
  const hasWhiteSurround = borderStyle === 'projecting' || borderStyle === 'thick';
  const surroundT = hasWhiteSurround
    ? Math.min(width * 0.14, height * 0.14, Math.max(3.2, 4.2 * pxPerInch)) : 0;
  const ox = x + surroundT, oy = y + surroundT;
  const ow = Math.max(6, width - surroundT * 2), oh = Math.max(6, height - surroundT * 2);
  const frameColor = resolveFrameColor(borderStyle === 'contrasting' ? '#23272D' : color, mode, '#252A31');
  const frameT = Math.max(1.2, Math.min(ow * 0.07, oh * 0.07, 1.7 * pxPerInch));
  const ix = ox + frameT, iy = oy + frameT;
  const iw = Math.max(3, ow - frameT * 2), ih = Math.max(3, oh - frameT * 2);
  let cols = 2, rows = 1;
  if (el.kind === 'fixed-picture-window' || el.kind === 'slit-window') {
    cols = el.divisions !== undefined ? clampDivisions(el.divisions) : 1;
    rows = el.kind === 'slit-window' && height > width * 3.2 ? 3 : 1;
  } else if (el.kind === 'staircase-glazing' || winStyle === 'tall-stair') {
    cols = el.divisions !== undefined ? clampDivisions(el.divisions) : 2;
    rows = Math.max(3, Math.min(7, Math.round(height / Math.max(18, 28 * pxPerInch))));
  } else if (el.kind === 'ribbon-strip-window') {
    cols = el.divisions !== undefined ? clampDivisions(el.divisions) : 4; rows = 1;
  } else if (el.kind === 'triple-casement-window' || winStyle === 'sliding-3') {
    cols = el.divisions !== undefined ? clampDivisions(el.divisions) : 3; rows = 1;
  } else if (el.kind === 'four-track-sliding-window') {
    cols = el.divisions !== undefined ? clampDivisions(el.divisions) : 4; rows = 1;
  } else if (el.kind === 'french-window' || winStyle === 'french-casement') {
    cols = el.divisions !== undefined ? clampDivisions(el.divisions) : 2; rows = 3;
  } else {
    cols = el.divisions !== undefined ? clampDivisions(el.divisions) : 2; rows = 1;
  }
  const isLouvreVent = el.kind === 'louvered-ventilator' || el.kind === 'toilet-vent' || winStyle === 'french-casement';
  const showSafetyBars = winStyle === 'safety-grill';
  const mullW = Math.max(1.1, Math.min(2.4, 1.5 * pxPerInch));
  const cellW = iw / cols, cellH = ih / rows;
  const surroundFill = isClay ? '#FFFFFF' : '#F4F2EC';
  return (
    <g data-hero-element={el.kind}>
      {hasWhiteSurround && (
        <g>
          <rect x={x} y={y} width={width} height={height} fill={surroundFill}
            stroke={tokens.hideMassingOutlines ? 'none' : tokens.inkProfile} strokeWidth={tokens.swDetail} />
          <polygon points={quadPoints(x, y, x + width, y, ox + ow, oy, ox, oy)} fill="#1D1914" fillOpacity={0.14} />
          <polygon points={quadPoints(x, y, ox, oy, ox, oy + oh, x, y + height)} fill="#1D1914" fillOpacity={0.09} />
          <line x1={x + 0.8} y1={y + 0.8} x2={x + width - 0.8} y2={y + 0.8} stroke="#FFFFFF" strokeOpacity={0.75} strokeWidth={0.8} />
        </g>
      )}
      <rect x={ox} y={oy} width={ow} height={oh} fill={frameColor}
        stroke={tokens.hideMassingOutlines ? '#1F242B' : tokens.inkProfile}
        strokeOpacity={tokens.hideMassingOutlines ? 0.55 : 1} strokeWidth={tokens.swDetail} />
      {isLouvreVent ? (
        <g>
          <rect x={ix} y={iy} width={iw} height={ih} fill={isClay ? '#5E656F' : '#1E2126'} />
          {Array.from({ length: Math.max(6, Math.min(22, Math.round(ih / 2.6))) }).map((_, idx, arr) => {
            const step = ih / arr.length;
            return <g key={`lv-b-${idx}`}>
              <rect x={ix + 0.6} y={iy + idx * step + step * 0.18}
                width={Math.max(1, iw - 1.2)} height={Math.max(0.9, step * 0.42)}
                fill={isClay ? '#9AA1AB' : '#3D434B'} />
              <line x1={ix + 0.6} y1={iy + idx * step + step * 0.18} x2={ix + iw - 0.6}
                y2={iy + idx * step + step * 0.18} stroke="#FFFFFF" strokeOpacity={0.16} strokeWidth={0.45} />
            </g>;
          })}
          <rect x={ix + iw / 2 - mullW / 2} y={iy} width={mullW} height={ih} fill={frameColor} />
        </g>
      ) : (
        <g>
          {Array.from({ length: rows }).map((_, r) =>
            Array.from({ length: cols }).map((__, c) => (
              <ArchGlassPane key={`wp-${r}-${c}`} x={ix + c * cellW} y={iy + r * cellH}
                w={Math.max(1, cellW)} h={Math.max(1, cellH)} mode={mode} sunSettings={sunSettings}
                uid={ctx.uid}
                suppressSheen={el.kind === 'staircase-glazing' || winStyle === 'tall-stair'}
                showDrapes={rows === 1 && cols <= 3} isTransom={rows > 2} />
            )))}
          {Array.from({ length: Math.max(0, cols - 1) }).map((_, i) => {
            const mx = ix + (i + 1) * cellW - mullW / 2;
            return (<g key={`vm-${i}`}>
              <rect x={mx} y={iy} width={mullW} height={ih} fill={frameColor} />
              <line x1={mx + 0.35} y1={iy} x2={mx + 0.35} y2={iy + ih} stroke="#FFFFFF" strokeOpacity={0.2} strokeWidth={0.45} />
            </g>);
          })}
          {Array.from({ length: Math.max(0, rows - 1) }).map((_, i) => {
            const my = iy + (i + 1) * cellH - mullW / 2;
            return (<g key={`hm-${i}`}>
              <rect x={ix} y={my} width={iw} height={mullW} fill={frameColor} />
              <line x1={ix} y1={my + 0.35} x2={ix + iw} y2={my + 0.35} stroke="#FFFFFF" strokeOpacity={0.22} strokeWidth={0.45} />
            </g>);
          })}
          {showSafetyBars &&
            Array.from({ length: Math.max(4, Math.min(10, Math.round(ih / 6))) }).map((_, i, arr) => (
              <line key={`sg-${i}`} x1={ix} y1={iy + ((i + 1) * ih) / (arr.length + 1)}
                x2={ix + iw} y2={iy + ((i + 1) * ih) / (arr.length + 1)} stroke={frameColor} strokeWidth={0.85} />
            ))}
        </g>
      )}
      <rect x={x - 1.2} y={y + height - Math.min(2.2, frameT)} width={width + 2.4}
        height={Math.min(2.4, Math.max(1.4, frameT * 0.9))}
        fill={isClay ? '#ECEEF2' : hasWhiteSurround ? surroundFill : '#DAD5CB'}
        stroke={tokens.hideMassingOutlines ? 'none' : tokens.inkDetail} strokeWidth={0.55} />
    </g>
  );
}

// 2. HERO DOORS, BALCONY SLIDERS & SECTIONAL GARAGE DOOR
function renderHeroDoor(ctx: HeroRenderCtx): ReactNode {
  const { el, x, y, width, height, pxPerInch, color, mode, sunSettings } = ctx;
  const tokens = getFinishTokens(mode);
  const isClay = tokens.monochromeClay;
  const doorStyle = (el.style as DoorStyle | undefined) ?? 'standard';
  if (doorStyle === 'arched') return null;
  if (el.kind === 'balcony-glass-slider' || el.kind === 'glass-panel-door' ||
      el.kind === 'french-door' || doorStyle === 'glass-slider') {
    const panels = el.divisions !== undefined ? clampDivisions(el.divisions)
      : el.kind === 'glass-panel-door' ? 1 : 2;
    const frameColor = resolveFrameColor(color, mode, '#252A31');
    const frameT = Math.max(1.8, Math.min(width * 0.06, 2.4 * pxPerInch));
    const ix = x + frameT, iy = y + frameT;
    const iw = Math.max(4, width - frameT * 2), ih = Math.max(4, height - frameT * 2);
    const panelW = iw / panels;
    const stileW = Math.max(1.4, Math.min(2.6, 1.8 * pxPerInch));
    const isFrench = el.kind === 'french-door';
    return (
      <g data-hero-element={el.kind}>
        <rect x={x} y={y} width={width} height={height} fill={frameColor}
          stroke={tokens.hideMassingOutlines ? '#1F242B' : tokens.inkProfile}
          strokeOpacity={tokens.hideMassingOutlines ? 0.5 : 1} strokeWidth={tokens.swDetail} />
        {Array.from({ length: panels }).map((_, i) => {
          const px = ix + i * panelW;
          return (<g key={`bsl-${i}`}>
            <ArchGlassPane x={px + stileW * 0.4} y={iy + stileW * 0.3}
              w={Math.max(2, panelW - stileW * 0.8)} h={Math.max(2, ih - stileW * 0.6)}
              mode={mode} sunSettings={sunSettings} uid={ctx.uid} showDrapes />
            {isFrench && [0.28, 0.56, 0.8].map((rf, ri) => (
              <line key={`fm-${i}-${ri}`} x1={px + 1} y1={iy + ih * rf} x2={px + panelW - 1}
                y2={iy + ih * rf} stroke={frameColor} strokeWidth={1.1} />))}
            {i > 0 && <rect x={px - stileW / 2} y={iy} width={stileW} height={ih} fill={frameColor} />}
          </g>);
        })}
        {panels >= 2 && ih >= 22 && (<g>
          <rect x={ix + panelW - stileW * 1.4} y={iy + ih * 0.44} width={1.2}
            height={Math.min(12, ih * 0.15)} rx={0.5} fill={isClay ? '#E2E5EA' : '#D9DFE6'} />
          <rect x={ix + panelW + stileW * 0.4} y={iy + ih * 0.44} width={1.2}
            height={Math.min(12, ih * 0.15)} rx={0.5} fill={isClay ? '#E2E5EA' : '#D9DFE6'} />
        </g>)}
      </g>
    );
  }
  if (el.kind === 'sectional-garage-door') {
    const baseFill = isClay ? '#C8CDD6' : isDarkHex(color) ? color : '#4A4640';
    const sections = 4, secH = height / sections;
    return (
      <g data-hero-element="sectional-garage-door">
        <rect x={x} y={y} width={width} height={height} fill={baseFill}
          stroke={tokens.hideMassingOutlines ? 'none' : tokens.inkProfile} strokeWidth={tokens.swDetail} />
        {Array.from({ length: sections }).map((_, idx) => {
          const sy = y + idx * secH;
          return (<g key={`sgd-${idx}`}>
            <rect x={x + 1} y={sy + 1} width={Math.max(2, width - 2)} height={Math.max(2, secH - 2)}
              fill={idx % 2 === 0 ? '#FFFFFF' : '#000000'} fillOpacity={idx % 2 === 0 ? 0.04 : 0.07} />
            {idx > 0 && <line x1={x} y1={sy} x2={x + width} y2={sy} stroke="#1B1917" strokeOpacity={0.55} strokeWidth={1.0} />}
          </g>);
        })}
        <rect x={x} y={y} width={width} height={Math.min(10, height * 0.16)} fill={archSvgUrl(ctx.uid, 'arch-ao-top')} fillOpacity={0.68} />
      </g>
    );
  }
  const frameT = Math.max(1.8, Math.min(width * 0.09, 2.6 * pxPerInch));
  const ix = x + frameT, iy = y + frameT;
  const iw = Math.max(4, width - frameT * 2), ih = Math.max(4, height - frameT);
  const isCharcoalDoor = isDarkHex(color) && !/#5E3E29|#6B4226|#7A5135|#8A5E3B|#8C603D/i.test(color);
  const doorFill = isClay ? '#969DA7' : color && color.toUpperCase() !== '#FFFFFF' ? color : '#8C603D';
  const frameFill = isClay ? '#5B616B' : '#2E2620';
  const isDouble = doorStyle === 'double';
  const grooveCount = 4;
  return (
    <g data-hero-element={el.kind}>
      <rect x={x} y={y} width={width} height={height} fill={frameFill}
        stroke={tokens.hideMassingOutlines ? 'none' : tokens.inkProfile} strokeWidth={tokens.swDetail} />
      <rect x={ix} y={iy} width={iw} height={ih} fill={doorFill} />
      {!isClay && !isCharcoalDoor && (
        <rect x={ix} y={iy} width={iw} height={ih} fill={archSvgUrl(ctx.uid, 'arch-mat-teak-cladding')} fillOpacity={0.58} />)}
      {Array.from({ length: grooveCount }).map((_, idx) => {
        const gy = iy + ((idx + 1) * ih) / (grooveCount + 1);
        return (<g key={`dg-${idx}`}>
          <line x1={ix + 1} y1={gy} x2={ix + iw - 1} y2={gy} stroke="#1E1712" strokeOpacity={0.44} strokeWidth={0.85} />
          <line x1={ix + 1} y1={gy + 0.8} x2={ix + iw - 1} y2={gy + 0.8} stroke="#FFFFFF" strokeOpacity={0.18} strokeWidth={0.5} />
        </g>);
      })}
      {isDouble && <line x1={ix + iw / 2} y1={iy} x2={ix + iw / 2} y2={iy + ih}
        stroke="#1C1814" strokeOpacity={0.7} strokeWidth={1.1} />}
      <rect x={ix} y={iy} width={iw} height={Math.min(8, ih * 0.14)} fill={archSvgUrl(ctx.uid, 'arch-ao-top')} fillOpacity={0.52} />
      <rect x={ix} y={iy} width={Math.min(6, iw * 0.16)} height={ih} fill={archSvgUrl(ctx.uid, 'arch-ao-left')} fillOpacity={0.35} />
      {ih >= 20 && (<g>
        <rect x={isDouble ? ix + iw * 0.44 : ix + iw * 0.78} y={iy + ih * 0.36}
          width={Math.max(1.3, iw * 0.045)} height={Math.min(20, ih * 0.28)} rx={0.6}
          fill={isClay ? '#EEF0F3' : '#E2D8C3'} stroke="#3B332B" strokeWidth={0.4} />
        {isDouble && <rect x={ix + iw * 0.53} y={iy + ih * 0.36}
          width={Math.max(1.3, iw * 0.045)} height={Math.min(20, ih * 0.28)} rx={0.6}
          fill={isClay ? '#EEF0F3' : '#E2D8C3'} stroke="#3B332B" strokeWidth={0.4} />}
      </g>)}
    </g>
  );
}

// 3. HERO GLASS & ARCHITECTURAL METAL RAILINGS
function renderHeroRailing(ctx: HeroRenderCtx): ReactNode {
  const { el, x, y, width, height, pxPerInch, color, mode } = ctx;
  const tokens = getFinishTokens(mode);
  const isClay = tokens.monochromeClay;
  const isPhoto = mode === 'photoreal-daylight';
  const metalFill = resolveFrameColor(color, mode, '#333840');
  const railH = Math.max(1.8, Math.min(height * 0.085, 2.4 * pxPerInch));
  const shoeH = Math.max(1.8, Math.min(height * 0.1, 2.6 * pxPerInch));
  const postW = Math.max(1.4, Math.min(width * 0.02, 2.0 * pxPerInch));
  if (el.kind === 'frameless-glass-railing' || el.kind === 'glass-handrail-railing' ||
      el.kind === 'glass-posts-railing') {
    const panels = Math.max(2, Math.min(6, Math.round(width / Math.max(26, 36 * pxPerInch))));
    const panelW = width / panels;
    const glassY = y + railH + 0.6;
    const glassH = Math.max(4, height - railH - shoeH - 1.2);
    const showPosts = el.kind !== 'frameless-glass-railing' || panels <= 5;
    const glassTint = isClay ? '#B9C0C9' : isPhoto ? '#8FA3AD' : '#A7B4B6';
    return (
      <g data-hero-element={el.kind}>
        {!isClay && width >= 60 && height >= 16 && (
          <ArchBalconyPlanterFoliage x={x + 6} baseY={y + height - shoeH}
            width={Math.max(10, width - 12)} maxHeight={Math.min(glassH * 0.62, 16)} mode={mode} />)}
        {Array.from({ length: panels }).map((_, idx) => {
          const gx = x + idx * panelW + (showPosts ? postW * 0.55 : 0.8);
          const gw = Math.max(2, panelW - (showPosts ? postW * 1.1 : 1.6));
          const clampSz = Math.max(1.3, Math.min(2.2, 1.7 * pxPerInch));
          return (<g key={`hr-gp-${idx}`}>
            <rect x={gx} y={glassY} width={gw} height={glassH} fill={glassTint}
              fillOpacity={isClay ? 0.3 : isPhoto ? 0.38 : 0.34}
              stroke={isPhoto ? '#5C6F7C' : tokens.inkDetail} strokeOpacity={0.55} strokeWidth={0.55} />
            <polygon points={quadPoints(gx + gw * 0.08, glassY, gx + gw * 0.38, glassY,
              gx + gw * 0.14, glassY + glassH, gx, glassY + glassH)}
              fill="#FFFFFF" fillOpacity={isPhoto ? 0.38 : 0.3} />
            {glassH >= 12 && [0.24, 0.78].map((frac, ci) => (
              <g key={`hr-cl-${idx}-${ci}`}>
                <rect x={gx - 0.4} y={glassY + glassH * frac - clampSz / 2} width={clampSz}
                  height={clampSz} fill="#DCE1E6" stroke="#2F353C" strokeWidth={0.45} />
                <rect x={gx + gw - clampSz + 0.4} y={glassY + glassH * frac - clampSz / 2}
                  width={clampSz} height={clampSz} fill="#DCE1E6" stroke="#2F353C" strokeWidth={0.45} />
              </g>))}
          </g>);
        })}
        {showPosts && Array.from({ length: panels + 1 }).map((_, idx) => {
          const px = idx === 0 ? x : idx === panels ? x + width - postW : x + idx * panelW - postW / 2;
          return <rect key={`hr-p-${idx}`} x={px} y={y + railH * 0.4} width={postW}
            height={Math.max(4, height - railH * 0.4 - shoeH * 0.3)} fill={metalFill} />;
        })}
        <rect x={x - 0.6} y={y} width={width + 1.2} height={railH} fill={metalFill} />
        <line x1={x} y1={y + railH * 0.32} x2={x + width} y2={y + railH * 0.32}
          stroke="#FFFFFF" strokeOpacity={0.38} strokeWidth={0.6} />
        <rect x={x} y={y + height - shoeH} width={width} height={shoeH}
          fill={isClay ? '#D8DCE2' : '#4C5056'} />
      </g>
    );
  }
  const isHoriz = el.kind === 'ms-horizontal-railing';
  const postCount = Math.max(2, Math.min(8, Math.round(width / Math.max(28, 36 * pxPerInch)) + 1));
  return (
    <g data-hero-element={el.kind}>
      {isHoriz
        ? [0.28, 0.5, 0.72].map((f, idx) => (
            <rect key={`msh-${idx}`} x={x} y={y + height * f} width={width}
              height={Math.max(1.0, railH * 0.55)} fill={metalFill} />))
        : Array.from({ length: Math.max(6, Math.min(36, Math.round(width / Math.max(3.8, 4.5 * pxPerInch)))) })
            .map((_, idx, arr) => {
              const bx = x + ((idx + 0.5) * width) / arr.length;
              return <line key={`msv-${idx}`} x1={bx} y1={y + railH} x2={bx}
                y2={y + height - shoeH * 0.6} stroke={metalFill}
                strokeWidth={Math.max(0.85, Math.min(1.4, pxPerInch * 0.55))} />;
            })}
      {Array.from({ length: postCount }).map((_, idx) => {
        const px = idx === 0 ? x : idx === postCount - 1 ? x + width - postW
          : x + (idx * (width - postW)) / (postCount - 1);
        return <rect key={`msp-${idx}`} x={px} y={y} width={postW} height={height} fill={metalFill} />;
      })}
      <rect x={x - 0.6} y={y} width={width + 1.2} height={railH} fill={metalFill} />
      <rect x={x} y={y + height - shoeH * 0.7} width={width} height={shoeH * 0.7} fill={metalFill} />
    </g>
  );
}

// 4. HERO CANTILEVERED SLABS, C-FRAMES & BOX PORTALS
function renderHeroCantileverAndFrame(ctx: HeroRenderCtx): ReactNode {
  const { el, x, y, width, height, pxPerInch, color, mode, sunSettings } = ctx;
  const tokens = getFinishTokens(mode);
  const light = getLightingTokens(sunSettings.lightingMode);
  const isClay = tokens.monochromeClay;
  const strokeCol = tokens.hideMassingOutlines ? 'none' : tokens.inkProfile;
  if (el.kind === 'cantilever-slab-leds') {
    const isDarkSlab = isDarkHex(color);
    const fasciaFill = isClay ? '#FFFFFF' : isDarkSlab ? '#45494E' : color || '#F3EFE6';
    const soffitFill = isClay ? '#AEB4BE' : isDarkSlab ? '#2B2E33' : '#B7AEA0';
    const fasciaH = Math.max(4, height * 0.44);
    const soffitH = Math.max(3, height - fasciaH);
    const insetX = Math.min(width * 0.08, Math.max(4, soffitH * 0.62));
    const ledCount = Math.max(2, Math.min(6, Math.round(width / Math.max(30, 38 * pxPerInch))));
    const soffitPts = quadPoints(x, y + fasciaH, x + width, y + fasciaH,
      x + width - insetX, y + height, x + insetX, y + height);
    return (
      <g data-hero-element="cantilever-slab-leds">
        <polygon points={soffitPts} fill={soffitFill} stroke={strokeCol} strokeWidth={tokens.swHairline} />
        {tokens.usePencilHatch && <polygon points={soffitPts} fill={archSvgUrl(ctx.uid, 'arch-pencil-hatch')} />}
        {!isClay && soffitH >= 4 && Array.from({ length: ledCount }).map((_, idx) => {
          const lx = x + insetX + ((idx + 0.5) * Math.max(8, width - insetX * 2)) / ledCount;
          const ly = y + fasciaH + soffitH * 0.52;
          const rx = Math.max(2.0, Math.min(4.2, soffitH * 0.34));
          const ry = Math.max(1.0, rx * 0.42);
          return (<g key={`csl-led-${idx}`}>
            <ellipse cx={lx} cy={ly} rx={rx * (2.2 + light.lampGlowStrength * 1.4)}
              ry={ry * (2.0 + light.lampGlowStrength * 1.2)} fill={archSvgUrl(ctx.uid, 'arch-led-glow')}
              opacity={Math.min(1, 0.55 + light.lampGlowStrength * 0.55)} />
            <ellipse cx={lx} cy={ly} rx={rx} ry={ry} fill="#FFFDF5" stroke="#5F5446" strokeWidth={0.4} />
          </g>);
        })}
        <rect x={x} y={y} width={width} height={fasciaH} fill={fasciaFill}
          stroke={strokeCol} strokeWidth={tokens.swDetail} />
        {!isClay && isDarkSlab && (
          <rect x={x + 0.4} y={y + 0.4} width={Math.max(1, width - 0.8)}
            height={Math.max(1, fasciaH - 0.8)} fill={archSvgUrl(ctx.uid, 'arch-mat-acp-charcoal')} fillOpacity={0.85} />)}
        <line x1={x + 0.8} y1={y + 0.9} x2={x + width - 0.8} y2={y + 0.9} stroke="#FFFFFF"
          strokeOpacity={isDarkSlab ? 0.28 : 0.72} strokeWidth={0.85} />
      </g>
    );
  }
  if (el.kind === 'cantilever-slab-projection' || el.kind === 'horizontal-band' ||
      el.kind === 'sunshade-chajja') {
    const isDarkBand = isDarkHex(color);
    const fillMain = isClay ? '#FFFFFF' : color && color.toUpperCase() !== '#FFFFFF' ? color : '#F4F2EC';
    const dripH = Math.min(2.6, Math.max(1.2, height * 0.22));
    return (
      <g data-hero-element={el.kind}>
        <rect x={x} y={y} width={width} height={height} fill={fillMain}
          stroke={strokeCol} strokeWidth={tokens.swDetail} />
        {!isClay && isDarkBand && (
          <rect x={x + 0.4} y={y + 0.4} width={Math.max(1, width - 0.8)}
            height={Math.max(1, height - 0.8)} fill={archSvgUrl(ctx.uid, 'arch-mat-acp-charcoal')} fillOpacity={0.82} />)}
        <rect x={x} y={y + height - dripH} width={width} height={dripH} fill="#141210"
          fillOpacity={isClay ? 0.38 : isDarkBand ? 0.34 : 0.26} />
        <rect x={x + 2} y={y + height} width={Math.max(2, width - 4)} height={Math.min(7, height * 0.55)}
          fill={archSvgUrl(ctx.uid, 'arch-ao-top')} fillOpacity={isClay ? 0.55 : 0.42} />
        <line x1={x + 0.8} y1={y + 0.8} x2={x + width - 0.8} y2={y + 0.8} stroke="#FFFFFF"
          strokeOpacity={isDarkBand ? 0.28 : 0.76} strokeWidth={0.85} />
      </g>
    );
  }
  if (el.kind === 'frame-box-balcony' || el.kind === 'c-channel-box-band') {
    const frameFill = isClay ? '#FFFFFF' : color || '#F3EFE6';
    const recessWallFill = isClay ? '#9BA2AC' : mode === 'photoreal-daylight' ? '#E6E0D2' : '#D2C9B8';
    // Wood soffit + LEDs only on the balcony frame; the c-channel band gets
    // a plain plaster reveal soffit.
    const woodSoffit = el.kind === 'frame-box-balcony';
    const woodSoffitFill = isClay ? '#AEB4BE' : woodSoffit ? '#8C603D' : '#CFC7B8';
    const topT = Math.min(height * 0.12, Math.max(5.5, 9 * pxPerInch));
    const botT = Math.min(height * 0.13, Math.max(6.5, 10 * pxPerInch));
    const sideT = Math.min(width * 0.07, Math.max(5.0, 8 * pxPerInch));
    const soffitDepth = Math.min(height * 0.11, Math.max(4.5, 8.5 * pxPerInch));
    const sideReveal = Math.min(width * 0.06, Math.max(4.0, 7 * pxPerInch));
    const ix = x + sideT, iy = y + topT;
    const iw = Math.max(8, width - sideT * 2), ih = Math.max(8, height - topT - botT);
    const bx = ix + sideReveal, by = iy + soffitDepth;
    const bw = Math.max(4, iw - sideReveal * 2), bh = Math.max(4, ih - soffitDepth);
    const ledCount = Math.max(2, Math.min(4, Math.round(bw / Math.max(36, 48 * pxPerInch))));
    const soffitPts = quadPoints(ix, iy, ix + iw, iy, bx + bw, by, bx, by);
    const framePath = `M ${x} ${y} H ${x + width} V ${y + height} H ${x} Z M ${ix} ${iy} V ${iy + ih} H ${ix + iw} V ${iy} Z`;
    return (
      <g data-hero-element={el.kind}>
        <rect x={ix} y={iy} width={iw} height={ih} fill={recessWallFill} />
        <polygon points={quadPoints(ix, iy, bx, by, bx, iy + ih, ix, iy + ih)}
          fill={isClay ? '#7E868F' : '#A79C8A'} />
        <polygon points={quadPoints(ix + iw, iy, ix + iw, iy + ih, bx + bw, iy + ih, bx + bw, by)}
          fill={isClay ? '#8B929C' : '#B8AE9C'} />
        <polygon points={soffitPts} fill={woodSoffitFill} stroke={strokeCol}
          strokeOpacity={0.45} strokeWidth={0.5} />
        {!isClay && woodSoffit && <polygon points={soffitPts} fill={archSvgUrl(ctx.uid, 'arch-mat-teak-cladding')} fillOpacity={0.72} />}
        <polygon points={soffitPts} fill="#141210" fillOpacity={isClay ? 0.42 : 0.36} />
        {!isClay && woodSoffit && soffitDepth >= 4.5 && Array.from({ length: ledCount }).map((_, idx) => {
          const lx = bx + ((idx + 0.5) * bw) / ledCount;
          const ly = iy + soffitDepth * 0.52;
          const rx = Math.max(2.0, Math.min(3.8, soffitDepth * 0.34));
          const ry = Math.max(1.0, rx * 0.44);
          return (<g key={`fb-led-${idx}`}>
            <ellipse cx={lx} cy={ly} rx={rx * (2.2 + light.lampGlowStrength * 1.4)}
              ry={ry * (2.0 + light.lampGlowStrength * 1.2)} fill={archSvgUrl(ctx.uid, 'arch-led-glow')}
              opacity={Math.min(1, 0.52 + light.lampGlowStrength * 0.55)} />
            <ellipse cx={lx} cy={ly} rx={rx} ry={ry} fill="#FFFDF6" stroke="#615242" strokeWidth={0.4} />
          </g>);
        })}
        <rect x={bx} y={by} width={bw} height={Math.min(20, bh * 0.24)}
          fill={archSvgUrl(ctx.uid, 'arch-ao-top')} fillOpacity={0.62} />
        {tokens.usePencilHatch && (
          <rect x={bx} y={by} width={bw} height={Math.min(12, bh * 0.14)} fill={archSvgUrl(ctx.uid, 'arch-pencil-hatch')} />)}
        <path d={framePath} fill={frameFill} fillRule="evenodd" stroke={strokeCol} strokeWidth={tokens.swDetail} />
        {!isClay && <path d={framePath} fill={archSvgUrl(ctx.uid, 'arch-mat-stucco')} fillRule="evenodd" fillOpacity={0.32} />}
        <line x1={x + 1} y1={y + 0.9} x2={x + width - 1} y2={y + 0.9} stroke="#FFFFFF" strokeOpacity={0.78} strokeWidth={0.9} />
        <line x1={x + 1} y1={iy + ih + 0.8} x2={x + width - 1} y2={iy + ih + 0.8} stroke="#FFFFFF" strokeOpacity={0.72} strokeWidth={0.85} />
      </g>
    );
  }
  return null;
}

// 5. HERO CLADDING, STONE TOWERS, TEAK BAYS, ACP & GROOVED PIERS
function renderHeroCladding(ctx: HeroRenderCtx): ReactNode {
  const { el, x, y, width, height, pxPerInch, color, mode, sunSettings } = ctx;
  const tokens = getFinishTokens(mode);
  const light = getLightingTokens(sunSettings.lightingMode);
  const isClay = tokens.monochromeClay;
  const strokeCol = tokens.hideMassingOutlines ? 'none' : tokens.inkDetail;
  if (el.kind === 'stacked-stone-panel' || el.kind === 'travertine-stone-panel' ||
      el.kind === 'random-rubble-stone-panel') {
    const isDarkSlate = isDarkHex(color) || el.materialFinish === 'slate-grey';
    const baseFill = isClay ? '#E4E7EC' : isDarkSlate ? '#5D6268' : color || '#CBC5BA';
    const pat = isDarkSlate ? archSvgUrl(ctx.uid, 'arch-mat-slate-stone') : archSvgUrl(ctx.uid, 'arch-mat-stone-veneer');
    return (
      <g data-hero-element={el.kind}>
        <rect x={x} y={y} width={width} height={height} fill={baseFill} stroke={strokeCol} strokeWidth={tokens.swDetail} />
        {!isClay && <rect x={x + 0.4} y={y + 0.4} width={Math.max(1, width - 0.8)}
          height={Math.max(1, height - 0.8)} fill={pat} fillOpacity={0.96} />}
        <rect x={x} y={y} width={Math.min(10, width * 0.22)} height={height} fill="#FFFFFF" fillOpacity={0.09} />
        <rect x={x + width - Math.min(10, width * 0.22)} y={y} width={Math.min(10, width * 0.22)}
          height={height} fill={archSvgUrl(ctx.uid, 'arch-ao-right')} fillOpacity={0.34} />
      </g>
    );
  }
  if (el.kind === 'hpl-wood-plank-wall' || el.kind === 'wood-plank-cladding' ||
      el.kind === 'wpc-wood-panel' || el.kind === 'entrance-wood-sconce-panel') {
    const isVertical = el.kind === 'wood-plank-cladding' || el.kind === 'wpc-wood-panel';
    const baseFill = isClay ? '#DCDFE5' : color || '#9D6F47';
    const plankStep = Math.max(4.5, 6.2 * pxPerInch);
    return (
      <g data-hero-element={el.kind}>
        <rect x={x} y={y} width={width} height={height} fill={baseFill} stroke={strokeCol} strokeWidth={tokens.swDetail} />
        {!isClay && <rect x={x + 0.4} y={y + 0.4} width={Math.max(1, width - 0.8)}
          height={Math.max(1, height - 0.8)} fill={archSvgUrl(ctx.uid, 'arch-mat-teak-cladding')} fillOpacity={0.95} />}
        {isVertical &&
          Array.from({ length: Math.max(3, Math.min(20, Math.round(width / plankStep))) })
            .map((_, idx, arr) => {
              const vx = x + ((idx + 1) * width) / (arr.length + 1);
              return <line key={`vwg-${idx}`} x1={vx} y1={y} x2={vx} y2={y + height}
                stroke={isClay ? '#8E949E' : '#3E2512'} strokeOpacity={0.45} strokeWidth={0.65} />;
            })}
        {el.kind === 'entrance-wood-sconce-panel' && width >= 18 && height >= 26 && (() => {
          const sx = x + width * 0.82, sy = y + height * 0.42;
          const sw = Math.max(2.8, Math.min(5.5, 3.8 * pxPerInch));
          const sh = Math.max(5.5, Math.min(11, 7.5 * pxPerInch));
          return (<g>
            {!isClay && <circle cx={sx} cy={sy} r={sh * (1.2 + light.lampGlowStrength * 0.9)}
              fill={archSvgUrl(ctx.uid, 'arch-led-glow')} opacity={0.35 + light.lampGlowStrength * 0.6} />}
            <rect x={sx - sw / 2} y={sy - sh / 2} width={sw} height={sh} rx={0.6}
              fill="#262A30" stroke="#111316" strokeWidth={0.45} />
            <rect x={sx - sw * 0.36} y={sy - sh * 0.46} width={sw * 0.72} height={1.1} fill="#FFF2C4" />
            <rect x={sx - sw * 0.36} y={sy + sh * 0.36} width={sw * 0.72} height={1.1} fill="#FFF2C4" />
          </g>);
        })()}
      </g>
    );
  }
  if (el.kind === 'charcoal-grid-panel' || el.kind === 'acp-panel') {
    const baseFill = isClay ? '#CFD4DC' : color || '#45494F';
    const rows = Math.max(2, Math.min(8, Math.round(height / Math.max(24, 34 * pxPerInch))));
    const cols = width >= 48 ? Math.max(2, Math.min(4, Math.round(width / Math.max(26, 36 * pxPerInch)))) : 1;
    return (
      <g data-hero-element={el.kind}>
        <rect x={x} y={y} width={width} height={height} fill={baseFill} stroke={strokeCol} strokeWidth={tokens.swDetail} />
        {!isClay && <rect x={x + 0.4} y={y + 0.4} width={Math.max(1, width - 0.8)}
          height={Math.max(1, height - 0.8)} fill={archSvgUrl(ctx.uid, 'arch-mat-acp-charcoal')} fillOpacity={0.94} />}
        {Array.from({ length: rows - 1 }).map((_, idx) => {
          const ry = y + ((idx + 1) * height) / rows;
          return (<g key={`acp-rh-${idx}`}>
            <line x1={x} y1={ry} x2={x + width} y2={ry} stroke="#1B1E22" strokeOpacity={0.75} strokeWidth={1.0} />
            <line x1={x} y1={ry + 0.9} x2={x + width} y2={ry + 0.9} stroke="#FFFFFF" strokeOpacity={0.14} strokeWidth={0.45} />
          </g>);
        })}
        {Array.from({ length: cols - 1 }).map((_, idx) => {
          const cx = x + ((idx + 1) * width) / cols;
          return <line key={`acp-cv-${idx}`} x1={cx} y1={y} x2={cx} y2={y + height}
            stroke="#1B1E22" strokeOpacity={0.7} strokeWidth={1.0} />;
        })}
      </g>
    );
  }
  if (el.kind === 'cladding-panel' || el.kind === 'wall-base-mass') {
    const baseFill = isClay ? (isDarkHex(color||'') ? '#6E757F' : '#F4F5F7') : color || '#F1ECE2';
    const isDarkPanel = !isClay && isDarkHex(baseFill);
    const grooveCount = el.kind === 'cladding-panel' && height >= 40
      ? Math.max(2, Math.min(8, Math.round(height / Math.max(22, 30 * pxPerInch)))) : 0;
    return (
      <g data-hero-element={el.kind}>
        <rect x={x} y={y} width={width} height={height} fill={baseFill} stroke={strokeCol} strokeWidth={tokens.swDetail} />
        {!isClay && <rect x={x + 0.4} y={y + 0.4} width={Math.max(1, width - 0.8)}
          height={Math.max(1, height - 0.8)}
          fill={isDarkPanel ? archSvgUrl(ctx.uid, 'arch-mat-acp-charcoal') : archSvgUrl(ctx.uid, mode === 'architectural-ink' ? 'arch-mat-concrete-stipple' : 'arch-mat-stucco')}
          fillOpacity={isDarkPanel ? 0.78 : 0.42} />}
        {grooveCount > 0 && Array.from({ length: grooveCount - 1 }).map((_, idx) => {
          const gy = y + ((idx + 1) * height) / grooveCount;
          return (<g key={`clp-gr-${idx}`}>
            <line x1={x + 0.6} y1={gy} x2={x + width - 0.6} y2={gy}
              stroke={isDarkPanel ? '#191C20' : '#7D766C'} strokeOpacity={isClay ? 0.28 : 0.4} strokeWidth={0.75} />
            <line x1={x + 0.6} y1={gy + 0.8} x2={x + width - 0.6} y2={gy + 0.8} stroke="#FFFFFF"
              strokeOpacity={isDarkPanel ? 0.14 : 0.48} strokeWidth={0.5} />
          </g>);
        })}
      </g>
    );
  }
  return null;
}

// 6. HERO OPEN SLAT SCREENS & VERTICAL LOUVERS (SEE-THROUGH GAPS)
function renderHeroSlatScreen(ctx: HeroRenderCtx): ReactNode {
  const { el, x, y, width, height, pxPerInch, color, mode, sunSettings } = ctx;
  const tokens = getFinishTokens(mode);
  const isClay = tokens.monochromeClay;
  const isHorizontal = el.kind === 'horizontal-slat-panel';
  const isWoodSlats =
    el.kind === 'wood-slat-slit-screen' ||
    /wood|teak|walnut/.test(el.materialFinish ?? '') ||
    /#9A6A42|#8B5A3C|#7A5135|#9C6/i.test(color);
  const slatFill = isClay ? '#FFFFFF' : isWoodSlats ? color || '#96653E' : color || '#454A52';
  const slatStroke = tokens.hideMassingOutlines ? (isWoodSlats ? '#4E3119' : '#2B3038') : tokens.inkProfile;
  if (isHorizontal) {
    const count = Math.max(5, Math.min(20, Math.round(height / Math.max(4.5, 5.2 * pxPerInch))));
    const step = height / count, barH = Math.max(1.5, step * 0.46);
    return (
      <g data-hero-element="horizontal-slat-panel">
        {Array.from({ length: count }).map((_, idx) => {
          const sy = y + idx * step + (step - barH) * 0.5;
          return (<g key={`hsl-${idx}`}>
            <rect x={x} y={sy} width={width} height={barH} fill={slatFill} stroke={slatStroke} strokeWidth={0.5} />
            {!isClay && isWoodSlats && (
              <rect x={x} y={sy} width={width} height={barH}
                fill={archSvgUrl(ctx.uid, 'arch-mat-teak-vertical-slats')} fillOpacity={0.7} />
            )}
            <line x1={x + 0.6} y1={sy + 0.6} x2={x + width - 0.6} y2={sy + 0.6}
              stroke="#FFFFFF" strokeOpacity={0.32} strokeWidth={0.5} />
          </g>);
        })}
      </g>
    );
  }
  const pitch = Math.max(4.2, el.kind === 'parallel-strips' ? 8 * pxPerInch : 4.8 * pxPerInch);
  const count = Math.max(3, Math.min(24, Math.round(width / pitch)));
  const step = width / count, barW = Math.max(1.6, step * 0.52);
  const chanH = Math.max(1.6, 1.8 * pxPerInch);
  return (
    <g data-hero-element={el.kind}>
      {el.kind === 'wood-slat-slit-screen' && width >= 24 && (
        <g>{[0.3, 0.7].map((f, idx) => (
          <ArchGlassPane key={`wsss-g-${idx}`} x={x + width * f - Math.max(3, width * 0.08)}
            y={y + height * 0.22} w={Math.max(6, width * 0.16)} h={height * 0.44}
            mode={mode} sunSettings={sunSettings} uid={ctx.uid} showDrapes={false} />))}
        </g>)}
      {Array.from({ length: count }).map((_, idx) => {
        const sx = x + idx * step + (step - barW) * 0.5;
        return (<g key={`vsl-${idx}`}>
          <rect x={sx} y={y} width={barW} height={height} fill={slatFill} stroke={slatStroke} strokeWidth={0.5} />
          {!isClay && isWoodSlats && (
            <rect x={sx} y={y} width={barW} height={height}
              fill={archSvgUrl(ctx.uid, 'arch-mat-teak-vertical-slats')} fillOpacity={0.85} />
          )}
          <rect x={sx + barW * 0.65} y={y} width={barW * 0.35} height={height}
            fill="#1B1815" fillOpacity={isClay ? 0.18 : 0.24} />
          <line x1={sx + 0.45} y1={y} x2={sx + 0.45} y2={y + height} stroke="#FFFFFF" strokeOpacity={0.34} strokeWidth={0.45} />
        </g>);
      })}
      <rect x={x} y={y} width={width} height={chanH} fill={isClay ? '#E2E5EA' : '#32363C'} />
      <rect x={x} y={y + height - chanH} width={width} height={chanH} fill={isClay ? '#E2E5EA' : '#32363C'} />
    </g>
  );
}

// 7. HERO ROOF ELEMENTS (SOLAR HEATER, PERGOLA, MUMTY)
function renderHeroRoof(ctx: HeroRenderCtx): ReactNode {
  const { el, x, y, width, height, pxPerInch, color, mode } = ctx;
  const tokens = getFinishTokens(mode);
  const isClay = tokens.monochromeClay;
  const strokeCol = tokens.hideMassingOutlines ? '#2F3640' : tokens.inkProfile;
  if (el.kind === 'solar-water-heater') {
    const tankH = Math.max(6, height * 0.34), tankW = width * 0.84;
    const tankX = x + (width - tankW) / 2, tankY = y + height * 0.04;
    const tubeTopY = tankY + tankH * 0.86, tubeBotY = y + height - 2;
    const tubeCount = Math.max(8, Math.min(18, Math.round(tankW / 3.4)));
    const legCol = isClay ? '#5B616B' : '#2C3138';
    return (
      <g data-hero-element="solar-water-heater">
        <line x1={tankX + tankW * 0.14} y1={tankY + tankH} x2={tankX + tankW * 0.08} y2={y + height} stroke={legCol} strokeWidth={1.6} />
        <line x1={tankX + tankW * 0.86} y1={tankY + tankH} x2={tankX + tankW * 0.92} y2={y + height} stroke={legCol} strokeWidth={1.6} />
        <line x1={tankX + tankW * 0.06} y1={y + height - 1.2} x2={tankX + tankW * 0.94} y2={y + height - 1.2} stroke={legCol} strokeWidth={1.4} />
        {Array.from({ length: tubeCount }).map((_, idx) => {
          const tx = tankX + tankW * 0.08 + ((idx + 0.5) * tankW * 0.84) / tubeCount;
          return <line key={`swh-t-${idx}`} x1={tx} y1={tubeTopY} x2={tx - 2.5} y2={tubeBotY}
            stroke={isClay ? '#6D747E' : '#39424C'}
            strokeWidth={Math.max(1.2, (tankW * 0.56) / tubeCount)} strokeLinecap="round" />;
        })}
        <rect x={tankX} y={tankY} width={tankW} height={tankH} rx={tankH * 0.45}
          fill={isClay ? '#F4F5F7' : '#EFECE6'} stroke={strokeCol} strokeWidth={tokens.swDetail} />
        <rect x={tankX + tankH * 0.35} y={tankY + tankH * 0.16} width={Math.max(4, tankW - tankH * 0.7)}
          height={tankH * 0.22} rx={2} fill="#FFFFFF" fillOpacity={0.75} />
        <rect x={tankX + tankH * 0.2} y={tankY + tankH * 0.66} width={Math.max(4, tankW - tankH * 0.4)}
          height={tankH * 0.26} rx={2} fill="#22272E" fillOpacity={0.18} />
        <rect x={tankX} y={tankY} width={Math.max(3, tankH * 0.32)} height={tankH} rx={tankH * 0.35} fill={legCol} />
        <rect x={tankX + tankW - Math.max(3, tankH * 0.32)} y={tankY}
          width={Math.max(3, tankH * 0.32)} height={tankH} rx={tankH * 0.35} fill={legCol} />
      </g>
    );
  }
  if (el.kind === 'roof-pergola-canopy' || el.kind === 'terrace-pergola-roof' || el.kind === 'pergola') {
    const beamFill = isClay ? '#FFFFFF' : resolveFrameColor(color, mode, '#383C42');
    const postW = Math.max(2.6, Math.min(6, 4.2 * pxPerInch));
    const beamH = Math.max(3.6, Math.min(height * 0.18, 6 * pxPerInch));
    const rafterAreaH = Math.max(4, Math.min(height * 0.26, 11 * pxPerInch));
    const rafters = Math.max(5, Math.min(18, Math.round(width / Math.max(6.5, 8.5 * pxPerInch))));
    const step = (width - postW * 2) / rafters;
    const isRoofOnly = el.kind === 'terrace-pergola-roof';
    return (
      <g data-hero-element={el.kind}>
        {!isRoofOnly && (<>
          <rect x={x} y={y + beamH} width={postW} height={Math.max(4, height - beamH)}
            fill={beamFill} stroke={strokeCol} strokeWidth={tokens.swHairline} />
          <rect x={x + width - postW} y={y + beamH} width={postW} height={Math.max(4, height - beamH)}
            fill={beamFill} stroke={strokeCol} strokeWidth={tokens.swHairline} />
        </>)}
        {Array.from({ length: rafters }).map((_, idx) => (
          <rect key={`prg-r-${idx}`} x={x + postW + idx * step + step * 0.25} y={y + beamH * 0.85}
            width={Math.max(1.5, step * 0.44)}
            height={isRoofOnly ? Math.max(4, height - beamH) : rafterAreaH}
            fill={beamFill} stroke={strokeCol} strokeWidth={0.45} />))}
        <rect x={x - 1} y={y} width={width + 2} height={beamH} fill={beamFill}
          stroke={strokeCol} strokeWidth={tokens.swDetail} />
        <line x1={x} y1={y + 0.8} x2={x + width} y2={y + 0.8} stroke="#FFFFFF" strokeOpacity={0.35} strokeWidth={0.7} />
        {!isRoofOnly && <rect x={x} y={y + beamH + rafterAreaH} width={width}
          height={Math.max(1.8, beamH * 0.42)} fill={beamFill} stroke={strokeCol} strokeWidth={tokens.swHairline} />}
      </g>
    );
  }
  if (el.kind === 'staircase-mumty-room' || el.kind === 'staircase-mumty') {
    const wallFill = isClay ? '#F4F5F7' : color || '#EFECE4';
    const roofH = Math.max(4, height * 0.14);
    const doorW = Math.min(width * 0.36, 30 * pxPerInch);
    const doorH = Math.max(12, height - roofH - 4);
    const doorX = x + width * 0.14;
    return (
      <g data-hero-element={el.kind}>
        <rect x={x} y={y + roofH} width={width} height={height - roofH} fill={wallFill}
          stroke={strokeCol} strokeWidth={tokens.swDetail} />
        {!isClay && <rect x={x + 0.4} y={y + roofH + 0.4} width={Math.max(1, width - 0.8)}
          height={Math.max(1, height - roofH - 0.8)} fill={archSvgUrl(ctx.uid, 'arch-mat-stucco')} fillOpacity={0.35} />}
        <rect x={doorX} y={y + height - doorH} width={doorW} height={doorH}
          fill={isClay ? '#BFC5CE' : '#7D5436'} stroke={strokeCol} strokeWidth={0.65} />
        <rect x={doorX + doorW + 4} y={y + roofH + 4}
          width={Math.max(6, width - (doorX - x) - doorW - 10)} height={Math.max(8, height - roofH - 8)}
          fill={isClay ? '#9EA5AF' : '#3C4148'} />
        <rect x={x - 3} y={y} width={width + 6} height={roofH}
          fill={isClay ? '#FFFFFF' : '#F6F3EC'} stroke={strokeCol} strokeWidth={tokens.swDetail} />
        <rect x={x} y={y + roofH} width={width} height={Math.min(7, height * 0.12)}
          fill={archSvgUrl(ctx.uid, 'arch-ao-top')} fillOpacity={0.48} />
      </g>
    );
  }
  return null;
}

// 8. HERO COMPOUND WALLS, SLAT GATES & GATE PILLARS
function renderHeroCompound(ctx: HeroRenderCtx): ReactNode {
  const { el, x, y, width, height, pxPerInch, color, mode } = ctx;
  const tokens = getFinishTokens(mode);
  const isClay = tokens.monochromeClay;
  const strokeCol = tokens.hideMassingOutlines ? 'none' : tokens.inkDetail;
  if (el.kind === 'sliding-gate' || el.kind === 'ms-wood-sliding-gate') {
    const frameCol = isClay ? '#4B5058' : '#333840';
    const slatFill = isClay ? '#FFFFFF' : el.kind === 'ms-wood-sliding-gate' ? '#9B6B43'
      : color && !isDarkHex(color) ? color : '#EAECEF';
    const slatCount = Math.max(4, Math.min(8, Math.round(height / Math.max(8, 11 * pxPerInch))));
    const step = (height - 4) / slatCount, slatH = Math.max(2.4, step * 0.68);
    const postW = Math.max(2.0, Math.min(4.2, 3 * pxPerInch));
    return (
      <g data-hero-element={el.kind}>
        {Array.from({ length: slatCount }).map((_, idx) => (
          <rect key={`slg-${idx}`} x={x + postW} y={y + 2 + idx * step + (step - slatH) * 0.5}
            width={Math.max(4, width - postW * 2)} height={slatH} fill={slatFill}
            stroke={frameCol} strokeWidth={0.65} />))}
        {width >= 48 && height >= 28 && (<g>
          {[0.38, 0.54].map((f, idx) => (
            <rect key={`slg-m-${idx}`} x={x + width * f} y={y + height * 0.44}
              width={Math.max(6, width * 0.085)} height={height * 0.52}
              fill={isClay ? '#9AA0A9' : '#4E555E'} fillOpacity={0.72} stroke={frameCol} strokeWidth={0.65} />))}
        </g>)}
        <rect x={x} y={y} width={postW} height={height} fill={frameCol} />
        <rect x={x + width - postW} y={y} width={postW} height={height} fill={frameCol} />
        <rect x={x + width * 0.49} y={y} width={postW * 0.7} height={height} fill={frameCol} />
        <rect x={x} y={y} width={width} height={Math.max(1.8, postW * 0.7)} fill={frameCol} />
        <rect x={x} y={y + height - Math.max(2, postW * 0.8)} width={width}
          height={Math.max(2, postW * 0.8)} fill={frameCol} />
      </g>
    );
  }
  if (el.kind === 'vertical-bar-compound-gate' || el.kind === 'main-gate') {
    const barCol = isClay ? '#545A64' : resolveFrameColor(color, mode, '#383C42');
    const postW = Math.max(2.0, Math.min(4.0, 2.8 * pxPerInch));
    const bars = Math.max(6, Math.min(28, Math.round(width / Math.max(4, 4.8 * pxPerInch))));
    const leaves = el.divisions !== undefined ? clampDivisions(el.divisions) : width >= 60 ? 2 : 1;
    return (
      <g data-hero-element={el.kind}>
        {Array.from({ length: bars }).map((_, idx) => {
          const bx = x + postW + ((idx + 0.5) * (width - postW * 2)) / bars;
          return <line key={`vbg-${idx}`} x1={bx} y1={y + postW} x2={bx} y2={y + height - postW}
            stroke={barCol} strokeWidth={Math.max(1.1, Math.min(2.0, 1.4 * pxPerInch))} />;
        })}
        <rect x={x + postW} y={y + height * 0.76} width={Math.max(2, width - postW * 2)}
          height={height * 0.2} fill={barCol} fillOpacity={0.86} />
        <rect x={x} y={y} width={width} height={height} fill="none" stroke={barCol} strokeWidth={postW} />
        {leaves >= 2 && <rect x={x + width / 2 - postW * 0.45} y={y} width={postW * 0.9}
          height={height} fill={barCol} />}
      </g>
    );
  }
  if (el.kind === 'compound-wall' || el.kind === 'compound-wall-panel' || el.kind === 'gate-pillar') {
    const wallFill = isClay ? '#FFFFFF' : color || '#EFECE5';
    const copingH = Math.max(2.2, Math.min(5.5, 3.6 * pxPerInch));
    const plinthH = Math.max(3.0, Math.min(8, height * 0.14));
    const isPillar = el.kind === 'gate-pillar';
    return (
      <g data-hero-element={el.kind}>
        <rect x={x} y={y + copingH} width={width} height={Math.max(4, height - copingH)}
          fill={wallFill} stroke={strokeCol} strokeWidth={tokens.swDetail} />
        {!isClay && <rect x={x + 0.4} y={y + copingH + 0.4} width={Math.max(1, width - 0.8)}
          height={Math.max(2, height - copingH - 0.8)} fill={archSvgUrl(ctx.uid, 'arch-mat-stucco')} fillOpacity={0.4} />}
        {!isPillar && width >= 36 && height >= 26 && (
          <rect x={x + Math.min(8, width * 0.08)} y={y + copingH + Math.min(7, height * 0.14)}
            width={Math.max(6, width - Math.min(16, width * 0.16))}
            height={Math.max(6, height - copingH - plinthH - Math.min(12, height * 0.24))}
            fill="#000000" fillOpacity={isClay ? 0.02 : 0.035}
            stroke={tokens.inkHairline} strokeOpacity={0.45} strokeWidth={0.6} />)}
        <rect x={x} y={y + height - plinthH} width={width} height={plinthH} fill="#1E1B18" fillOpacity={0.08} />
        <rect x={x} y={y + copingH} width={width} height={Math.min(4, height * 0.08)}
          fill={archSvgUrl(ctx.uid, 'arch-ao-top')} fillOpacity={0.45} />
        <rect x={x - (isPillar ? 1.8 : 0.8)} y={y} width={width + (isPillar ? 3.6 : 1.6)}
          height={copingH} fill={isClay ? '#F4F5F7' : '#F6F3EC'} stroke={strokeCol} strokeWidth={tokens.swDetail} />
      </g>
    );
  }
  return null;
}


// 8b. HERO JAALI (vertical bars), FINE BRICK, GROOVE TOWER, STEEL DOOR, COLUMN
function renderHeroScreenAndMasonry(ctx: HeroRenderCtx): ReactNode {
  const { el, x, y, width, height, pxPerInch, color, mode } = ctx;
  const tokens = getFinishTokens(mode);
  const isClay = tokens.monochromeClay;
  const strokeCol = tokens.hideMassingOutlines ? 'none' : tokens.inkDetail;
  if (el.kind === 'jaali-screen' || el.kind === 'leaf-jaali-screen') {
    // Reference jaali = dense vertical bars over dark glass, one small square
    // opening — NOT a diamond lattice. Holes stay see-through between bars.
    const barCol = isClay ? '#4B5058' : '#23262B';
    const pitch = Math.max(4.6, 6 * pxPerInch);
    const count = Math.max(6, Math.min(40, Math.round(width / pitch)));
    const step = width / count, barW = Math.max(1.1, step * 0.38);
    const sq = Math.min(width * 0.16, height * 0.16);
    return (
      <g data-hero-element={el.kind}>
        {/* No opaque backing: holes between bars stay see-through to the
            wall/glass behind. Only a faint transparent shadow wash. */}
        <rect x={x} y={y} width={width} height={height} fill="#1D1914" fillOpacity={0.08} />
        {Array.from({ length: count }).map((_, idx) => (
          <g key={`jl-${idx}`}>
            <rect x={x + idx * step + (step - barW) / 2} y={y}
              width={barW} height={height} fill={barCol} />
            {!isClay && (
              <rect x={x + idx * step + (step - barW) / 2} y={y}
                width={barW} height={height}
                fill={archSvgUrl(ctx.uid, 'arch-mat-concrete-stipple')}
                fillOpacity={0.35} style={{ mixBlendMode: 'multiply' }} />
            )}
          </g>
        ))}
        {[0.34, 0.67].map((f, idx) => (
          <line key={`jl-h-${idx}`} x1={x} y1={y + height * f} x2={x + width} y2={y + height * f}
            stroke={barCol} strokeWidth={Math.max(1.2, 1.5 * pxPerInch)} />
        ))}
        <rect x={x + width * 0.08} y={y + height * 0.16} width={sq} height={sq}
          fill={isClay ? '#E8EBEF' : '#CFC8B8'} stroke={barCol} strokeWidth={1.4} />
        <rect x={x} y={y} width={width} height={height} fill="none" stroke={barCol} strokeWidth={1.8} />
      </g>
    );
  }
  if (el.kind === 'exposed-brick-panel') {
    // Fine brick courses at true scale (~3in course), light grey-washed brick
    const base = isClay ? '#E4E7EC' : color || '#D8D5CE';
    const courseH = Math.max(2.2, 3 * pxPerInch);
    const rows = Math.max(4, Math.min(48, Math.round(height / courseH)));
    const rh = height / rows;
    const brickW = Math.max(6, 9 * pxPerInch);
    return (
      <g data-hero-element={el.kind}>
        <rect x={x} y={y} width={width} height={height} fill={base} stroke={strokeCol} strokeWidth={tokens.swDetail} />
        {!isClay && (
          <rect x={x + 0.4} y={y + 0.4} width={Math.max(1, width - 0.8)}
            height={Math.max(1, height - 0.8)}
            fill={archSvgUrl(ctx.uid, 'arch-mat-exposed-brick')} fillOpacity={0.62} />
        )}
        {Array.from({ length: rows }).map((_, r) => {
          const ry = y + r * rh;
          const off = r % 2 === 0 ? 0 : brickW / 2;
          const cols = Math.ceil(width / brickW) + 1;
          return (<g key={`br-${r}`}>
            <rect x={x} y={ry} width={width} height={rh}
              fill={r % 3 === 0 ? '#000000' : '#FFFFFF'} fillOpacity={isClay ? 0.03 : 0.05} />
            <line x1={x} y1={ry} x2={x + width} y2={ry}
              stroke={isClay ? '#9AA1AB' : '#8E8A80'} strokeOpacity={0.55} strokeWidth={0.55} />
            {Array.from({ length: cols }).map((__, c) => {
              const vx = x + off + c * brickW;
              if (vx <= x + 1 || vx >= x + width - 1) return null;
              return <line key={`brv-${r}-${c}`} x1={vx} y1={ry} x2={vx} y2={ry + rh}
                stroke={isClay ? '#9AA1AB' : '#8E8A80'} strokeOpacity={0.45} strokeWidth={0.5} />;
            })}
          </g>);
        })}
        <rect x={x + width - Math.min(9, width * 0.14)} y={y} width={Math.min(9, width * 0.14)}
          height={height} fill={archSvgUrl(ctx.uid, 'arch-ao-right')} fillOpacity={0.4} />
      </g>
    );
  }
  if (el.kind === 'horizontal-groove') {
    // Grey groove-clad tower: strong horizontal shadow grooves every ~12in
    const base = isClay ? '#DDE1E7' : color || '#9AA0A6';
    const stepIn = Math.max(7, 12 * pxPerInch);
    const rows = Math.max(3, Math.min(30, Math.round(height / stepIn)));
    const rh = height / rows;
    return (
      <g data-hero-element={el.kind}>
        <rect x={x} y={y} width={width} height={height} fill={base} stroke={strokeCol} strokeWidth={tokens.swDetail} />
        {!isClay && <rect x={x} y={y} width={width} height={height} fill={archSvgUrl(ctx.uid, 'arch-mat-stucco')} fillOpacity={0.3} />}
        {Array.from({ length: rows }).map((_, r) => {
          const ry = y + r * rh;
          return (<g key={`hg-${r}`}>
            <rect x={x} y={ry} width={width} height={rh * 0.5} fill="#FFFFFF" fillOpacity={0.10} />
            {r > 0 && (<>
              <line x1={x} y1={ry} x2={x + width} y2={ry} stroke="#3E434A" strokeOpacity={0.65} strokeWidth={1.1} />
              <line x1={x} y1={ry + 1} x2={x + width} y2={ry + 1} stroke="#FFFFFF" strokeOpacity={0.4} strokeWidth={0.55} />
            </>)}
          </g>);
        })}
        <rect x={x} y={y} width={Math.min(7, width * 0.16)} height={height} fill="#FFFFFF" fillOpacity={0.12} />
        <rect x={x + width - Math.min(9, width * 0.2)} y={y} width={Math.min(9, width * 0.2)}
          height={height} fill={archSvgUrl(ctx.uid, 'arch-ao-right')} fillOpacity={0.5} />
      </g>
    );
  }
  if (el.kind === 'steel-security-door') {
    const leaf = isClay ? '#E8EBEF' : color && color.toUpperCase() !== '#FFFFFF' ? color : '#F2EFE8';
    const frame = isClay ? '#4B5058' : '#26292E';
    const ft = Math.max(1.6, 2 * pxPerInch);
    return (
      <g data-hero-element={el.kind}>
        <rect x={x} y={y} width={width} height={height} fill={frame} />
        <rect x={x + ft} y={y + ft} width={Math.max(3, width - ft * 2)} height={Math.max(3, height - ft)}
          fill={leaf} />
        <line x1={x + ft + 2} y1={y + height * 0.30} x2={x + width - ft - 2} y2={y + height * 0.30}
          stroke={frame} strokeOpacity={0.55} strokeWidth={0.9} />
        <path d={`M ${x + ft + 3} ${y + height - 3} L ${x + width - ft - 3} ${y + height * 0.34}`}
          stroke={frame} strokeOpacity={0.4} strokeWidth={1.0} fill="none" />
        <rect x={x + width * 0.72} y={y + height * 0.46} width={Math.max(1.4, width * 0.06)}
          height={Math.min(16, height * 0.2)} rx={0.6} fill={frame} />
        <rect x={x + ft} y={y + ft} width={Math.max(3, width - ft * 2)} height={Math.min(7, height * 0.1)}
          fill={archSvgUrl(ctx.uid, 'arch-ao-top')} fillOpacity={0.55} />
      </g>
    );
  }
  if (el.kind === 'square-column') {
    const base = isClay ? '#FFFFFF' : color || '#F4F2EC';
    return (
      <g data-hero-element={el.kind}>
        <rect x={x} y={y} width={width} height={height} fill={base} stroke={strokeCol} strokeWidth={tokens.swDetail} />
        <rect x={x} y={y} width={width * 0.34} height={height} fill="#FFFFFF" fillOpacity={0.35} />
        <rect x={x + width * 0.68} y={y} width={width * 0.32} height={height}
          fill="#141210" fillOpacity={isClay ? 0.20 : 0.16} />
      </g>
    );
  }
  return null;
}

// 9. STAGE 5 HERO ELEMENTS (curtains/interior, deep reveal, AC unit)
function renderHeroStage5(ctx: HeroRenderCtx): ReactNode {
  const { el, x, y, width, height, pxPerInch, color, mode } = ctx;
  if (el.kind === 'curtain-interior') {
    return (
      <g data-hero-element={el.kind}>
        <CurtainInteriorSvg x={x} y={y} width={width} height={height}
          pxPerInch={pxPerInch} style={el.curtainStyle}
          palette={stage5Palette(mode, color, color)} />
      </g>
    );
  }
  if (el.kind === 'deep-reveal-window') {
    return (
      <g data-hero-element={el.kind}>
        <DeepRevealWindowSvg x={x} y={y} width={width} height={height}
          pxPerInch={pxPerInch}
          palette={stage5Palette(mode, color, el.secondaryColor)}
          curtainStyle={el.curtainStyle}
          revealDepthInches={el.revealDepthInches}
          divisions={el.divisions} />
      </g>
    );
  }
  return (
    <g data-hero-element={el.kind}>
      <AcOutdoorUnitSvg x={x} y={y} width={width} height={height}
        pxPerInch={pxPerInch} palette={stage5Palette(mode, color)} />
    </g>
  );
}

// 10. UNIFIED HERO DISPATCHER
const HERO_KINDS = new Set([
  'window','fixed-picture-window','staircase-glazing','slit-window','ribbon-strip-window',
  'triple-casement-window','four-track-sliding-window','french-window','louvered-ventilator','toilet-vent',
  'door','balcony-glass-slider','flush-grooved-door','royal-teak-door','pivot-door','glass-panel-door',
  'french-door','sectional-garage-door',
  'frameless-glass-railing','glass-handrail-railing','glass-posts-railing','ms-vertical-railing','ms-horizontal-railing',
  'cantilever-slab-leds','cantilever-slab-projection','horizontal-band','sunshade-chajja','frame-box-balcony','c-channel-box-band',
  'stacked-stone-panel','travertine-stone-panel','random-rubble-stone-panel','hpl-wood-plank-wall',
  'wood-plank-cladding','wpc-wood-panel','entrance-wood-sconce-panel','charcoal-grid-panel','acp-panel',
  'cladding-panel','wall-base-mass',
  'vertical-ms-louver-fins','wood-slat-slit-screen','horizontal-slat-panel','parallel-strips',
  'solar-water-heater','roof-pergola-canopy','terrace-pergola-roof','pergola','staircase-mumty-room','staircase-mumty',
  'sliding-gate','ms-wood-sliding-gate','vertical-bar-compound-gate','main-gate','compound-wall',
  'compound-wall-panel','gate-pillar',
  'jaali-screen','leaf-jaali-screen','exposed-brick-panel','horizontal-groove',
  'steel-security-door','square-column',
  'curtain-interior','deep-reveal-window','ac-outdoor-unit',
  ...REF9_KINDS,
]);

/** True when renderHeroElement will draw (not fall back) — used to skip the
 *  generic depth overlay so hero textures/glass are not double-applied. */
export function willRenderHeroElement(el: FacadeElement): boolean {
  if (!HERO_KINDS.has(el.kind)) return false;
  if (el.style === 'circular' || el.style === 'arch' || el.style === 'arched') return false;
  return true;
}

export function renderHeroElement(
  el: FacadeElement, x: number, y: number, width: number, height: number,
  pxPerInch: number, color: string, mode: RenderFinish2D,
  sunSettings: ArchSunSettings = DEFAULT_SUN_SETTINGS,
  idPrefix?: string
): ReactNode | null {
  const ctx: HeroRenderCtx = {
    uid: (id: string) => archSvgId(idPrefix, id),
    el, x, y, width, height, pxPerInch, color, mode, sunSettings,
  };
  switch (el.kind) {
    case 'window': case 'fixed-picture-window': case 'staircase-glazing': case 'slit-window':
    case 'ribbon-strip-window': case 'triple-casement-window': case 'four-track-sliding-window':
    case 'french-window': case 'louvered-ventilator': case 'toilet-vent':
      return renderHeroWindow(ctx);
    case 'door': case 'balcony-glass-slider': case 'flush-grooved-door': case 'royal-teak-door':
    case 'pivot-door': case 'glass-panel-door': case 'french-door': case 'sectional-garage-door':
      return renderHeroDoor(ctx);
    case 'frameless-glass-railing': case 'glass-handrail-railing': case 'glass-posts-railing':
    case 'ms-vertical-railing': case 'ms-horizontal-railing':
      return renderHeroRailing(ctx);
    case 'cantilever-slab-leds': case 'cantilever-slab-projection': case 'horizontal-band':
    case 'sunshade-chajja': case 'frame-box-balcony': case 'c-channel-box-band':
      return renderHeroCantileverAndFrame(ctx);
    case 'stacked-stone-panel': case 'travertine-stone-panel': case 'random-rubble-stone-panel':
    case 'hpl-wood-plank-wall': case 'wood-plank-cladding': case 'wpc-wood-panel':
    case 'entrance-wood-sconce-panel': case 'charcoal-grid-panel': case 'acp-panel':
    case 'cladding-panel': case 'wall-base-mass':
      return renderHeroCladding(ctx);
    case 'vertical-ms-louver-fins': case 'wood-slat-slit-screen':
    case 'horizontal-slat-panel': case 'parallel-strips':
      return renderHeroSlatScreen(ctx);
    case 'solar-water-heater': case 'roof-pergola-canopy': case 'terrace-pergola-roof':
    case 'pergola': case 'staircase-mumty-room': case 'staircase-mumty':
      return renderHeroRoof(ctx);
    case 'sliding-gate': case 'ms-wood-sliding-gate': case 'vertical-bar-compound-gate':
    case 'main-gate': case 'compound-wall': case 'compound-wall-panel': case 'gate-pillar':
      return renderHeroCompound(ctx);
    case 'jaali-screen': case 'leaf-jaali-screen': case 'exposed-brick-panel':
    case 'horizontal-groove': case 'steel-security-door': case 'square-column':
      return renderHeroScreenAndMasonry(ctx);
    case 'curtain-interior': case 'deep-reveal-window': case 'ac-outdoor-unit':
      return renderHeroStage5(ctx);
    case 'cantilever-soffit-slab': case 'side-return-wall': case 'perforated-metal-screen':
    case 'rounded-frame-balcony': case 'arched-soffit-balcony': case 'timber-louver-shutters':
    case 'geometric-laser-screen': case 'car-silhouette': case 'scale-figure':
      return <g data-hero-element={el.kind}><Ref9ElementSvg kind={el.kind} x={x} y={y} width={width} height={height} color={color} /></g>;
    default:
      if (HERO_KINDS.has(el.kind))
        console.error(`[FacadeStudio] Hero kind "${el.kind}" has no hero renderer — falling back (parity bug)`);
      return null;
  }
}
