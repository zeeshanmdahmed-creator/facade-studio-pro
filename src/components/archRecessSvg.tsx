/**
 * Architectural 1-point perspective recess-box system (2D = 3D = BOQ).
 * Outer face stays strictly orthographic; inner soffit planks, return walls,
 * floor joints, oval recessed downlights, and 45° cast shadows converge
 * inward from `recessDepthInches` (0–72") so 2D elevations read genuinely 3D.
 */
import { useId, type ReactNode } from 'react';
import {
  clampRecessDepthInches,
  getDefaultRecessDepthInches,
  supportsRecessKind,
  type ElementKind,
} from '../lib/elements';
import type { LightingMode2D, RenderFinish2D } from '../lib/archDepthEngine';

export interface RecessInset {
  ix: number;
  iyTop: number;
  iyBot: number;
  depth: number;
  ixLeft: number;
  ixRight: number;
}

/** Pixel inset of the back plane for a given recess depth. */
export function recessInset(
  kind: ElementKind,
  width: number,
  height: number,
  pxPerInch: number,
  recessDepthInches?: number,
  perspective?: { x: number; y: number; vanishX?: number; horizonY?: number; focalPx?: number }
): RecessInset | null {
  if (!supportsRecessKind(kind)) return null;
  // NaN/div0 guards: corrupt size/scale/depth degrades to no recess frame.
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    !Number.isFinite(pxPerInch) ||
    width < 18 ||
    height < 18 ||
    pxPerInch <= 0
  ) {
    return null;
  }
  const depth = clampRecessDepthInches(
    recessDepthInches ?? getDefaultRecessDepthInches(kind),
  );
  if (!Number.isFinite(depth) || depth <= 0) return null;
  
  let ix = Math.min(width * 0.16, Math.max(3, depth * pxPerInch * 0.32));
  let iyTop = Math.min(height * 0.16, Math.max(3, depth * pxPerInch * 0.36));
  let iyBot = Math.min(height * 0.10, Math.max(2, depth * pxPerInch * 0.19));
  
  let ixLeft = ix;
  let ixRight = ix;

  if (perspective?.vanishX !== undefined && perspective?.horizonY !== undefined) {
    const focal =
      perspective.focalPx !== undefined &&
      Number.isFinite(perspective.focalPx) &&
      perspective.focalPx > 0
        ? perspective.focalPx
        : 2000;
    const depthPx = depth * pxPerInch;
    const denom = depthPx + focal;
    const k =
      denom > 0 && Number.isFinite(denom)
        ? Math.max(0.03, Math.min(0.24, depthPx / denom))
        : 0.03;
    
    const absX = perspective.x;
    const absY = perspective.y;
    
    ixLeft = Math.max(0, (perspective.vanishX - absX) * k);
    ixRight = Math.max(0, ((absX + width) - perspective.vanishX) * k);
    iyTop = Math.max(0, (perspective.horizonY - absY) * k);
    iyBot = Math.max(0, ((absY + height) - perspective.horizonY) * k);

    const maxIx = width * 0.45;
    const maxIy = height * 0.45;
    ixLeft = Math.min(ixLeft, maxIx);
    ixRight = Math.min(ixRight, maxIx);
    iyTop = Math.min(iyTop, maxIy);
    iyBot = Math.min(iyBot, maxIy);
    
    ix = (ixLeft + ixRight) / 2;
  }

  if (
    ![ix, iyTop, iyBot, ixLeft, ixRight].every((v) => Number.isFinite(v))
  ) {
    return null;
  }
  return { ix, iyTop, iyBot, depth, ixLeft, ixRight };
}

export type RecessShape = 'rect' | 'rounded' | 'arch' | 'round';

export function recessShapeFor(kind: ElementKind): RecessShape {
  const k = String(kind);
  if (k === 'round-window' || k === 'circular-window') return 'round';
  if (/arched|arch-/.test(k)) return 'arch';
  if (/rounded|curved/.test(k)) return 'rounded';
  return 'rect';
}

export function recessShapePath(
  shape: RecessShape,
  x: number,
  y: number,
  w: number,
  h: number,
): string {
  if (shape === 'round') {
    const rx = w / 2;
    const ry = h / 2;
    return `M ${x + rx} ${y} A ${rx} ${ry} 0 1 1 ${x + rx - 0.01} ${y} Z`;
  }
  if (shape === 'arch') {
    const rx = w / 2;
    const ry = Math.min(rx, h * 0.44);
    return `M ${x} ${y + h} L ${x} ${y + ry} A ${rx} ${ry} 0 0 1 ${x + w} ${y + ry} L ${x + w} ${y + h} Z`;
  }
  if (shape === 'rounded') {
    const r = Math.min(w, h) * 0.2;
    return (
      `M ${x + r} ${y} L ${x + w - r} ${y} A ${r} ${r} 0 0 1 ${x + w} ${y + r} ` +
      `L ${x + w} ${y + h - r} A ${r} ${r} 0 0 1 ${x + w - r} ${y + h} ` +
      `L ${x + r} ${y + h} A ${r} ${r} 0 0 1 ${x} ${y + h - r} ` +
      `L ${x} ${y + r} A ${r} ${r} 0 0 1 ${x + r} ${y} Z`
    );
  }
  return `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
}

/**
 * Frame around an already-inset back-plane element. Children must be drawn
 * at (x+ixLeft, y+iyTop, w-ixLeft-ixRight, h-iyTop-iyBot) — use recessInset() to compute.
 */
export function RecessBoxFrame({
  kind,
  x,
  y,
  width: w,
  height: h,
  pxPerInch,
  recessDepthInches,
  mode,
  lightingMode = 'day',
  sunFromLeft = true,
  vanishX,
  horizonY,
  focalPx,
  suppressWoodSoffit = false,
  suppressLeds = false,
  children,
}: {
  kind: ElementKind;
  x: number;
  y: number;
  width: number;
  height: number;
  pxPerInch: number;
  recessDepthInches?: number;
  mode?: RenderFinish2D;
  lightingMode?: LightingMode2D;
  sunFromLeft?: boolean;
  vanishX?: number;
  horizonY?: number;
  focalPx?: number;
  suppressWoodSoffit?: boolean;
  suppressLeds?: boolean;
  children: ReactNode;
}) {
  const uid = useId().replace(/:/g, '');
  const ins = recessInset(kind, w, h, pxPerInch, recessDepthInches, { x, y, vanishX, horizonY, focalPx });
  if (!ins) return <>{children}</>;

  const modeStr = String(mode ?? '');
  const isClay = modeStr === 'sketchup-clay';
  const isInkWash = modeStr === 'architectural-ink' || modeStr === 'hand-rendered';
  const isDusk = lightingMode === 'dusk' || lightingMode === 'golden-hour';

  const pal = isClay
    ? { ink: '#1E232A', soffit: '#B8BEC7', soffitGrain: '#838B96', returnLit: '#ECEFF3', returnShaded: '#C2C9D2', floor: '#D9DEE5', floorJoint: '#9EA5B0', back: '#5E6570', shadow: '#242933', glass: '#8A919B' }
    : isInkWash
      ? { ink: '#1B2026', soffit: '#C7A987', soffitGrain: '#6B533B', returnLit: '#E7E2D8', returnShaded: '#ABA499', floor: '#CBC4B8', floorJoint: '#7D7568', back: '#332E28', shadow: '#1E242B', glass: '#BFD2DC' }
      : { ink: '#26231F', soffit: '#9C7A56', soffitGrain: '#5A412A', returnLit: '#DED5C6', returnShaded: '#B2A590', floor: '#B9AC96', floorJoint: '#6E604A', back: '#2B2722', shadow: '#1F1B16', glass: '#C5D7DD' };

  const { ixLeft, ixRight, iyTop, iyBot, depth } = ins;
  const bx = x + ixLeft;
  const by = y + iyTop;
  const bw = w - ixLeft - ixRight;
  const bh = h - iyTop - iyBot;
  const k = String(kind);
  const showFrontRailing =
    k !== 'balcony' && /balcony|loggia/.test(k) && !/slider/.test(k);
  const isGlass = /window|glazing|glass|slider|french/.test(k);
  const shade = Math.min(0.42, 0.16 + depth / 220);
  const railH = Math.min(h * 0.34, Math.max(14, 42 * pxPerInch));
  const leftShadeOp = sunFromLeft ? shade : shade * 0.34;
  const rightShadeOp = sunFromLeft ? shade * 0.34 : shade;
  const plankCount = Math.max(6, Math.min(20, Math.round(w / Math.max(5.5, 4.5 * pxPerInch))));
  // A6: wood soffit/planks/LEDs only on balcony/niche recesses. Windows,
  // doors, entrance panels and steps get a plain plaster reveal instead.
  const woodSoffitKind =
    /balcony|niche|loggia/.test(k) && !/slider|railing/.test(k);
  const plainSoffit = suppressWoodSoffit || !woodSoffitKind;
  const showLeds =
    woodSoffitKind && !isClay && !suppressLeds && depth >= 10 && w >= 36 && iyTop >= 4;
  const ledFracs = w >= 110 ? [0.22, 0.5, 0.78] : [0.3, 0.7];
  const ledRx = Math.max(1.8, Math.min(4.2, iyTop * 0.34));
  const ledRy = Math.max(0.9, Math.min(2.0, iyTop * 0.15));
  const castW = Math.min(bw * 0.42, ((ixLeft + ixRight) / 2) * 1.15);
  const castH = Math.min(bh * 0.38, iyTop * 1.35);

  const shape = recessShapeFor(kind);
  if (shape !== 'rect') {
    const outer = recessShapePath(shape, x, y, w, h);
    const inner = recessShapePath(shape, bx, by, bw, bh);
    const clipId = `recess-${shape}-${uid}`;
    const innerClipId = `recess-in-${shape}-${uid}`;
    const castDx = sunFromLeft ? castW * 0.7 : -castW * 0.7;
    const castDy = castH * 0.85;
    return (
      <g data-recess-box={kind} data-recess-depth={depth} data-recess-shape={shape}>
        <defs>
          <clipPath id={clipId}><path d={outer} /></clipPath>
          <clipPath id={innerClipId}><path d={inner} /></clipPath>
          <linearGradient id={`grad-curve-${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="rgba(0,0,0,0.4)" />
            <stop offset="15%" stopColor="rgba(0,0,0,0)" />
            <stop offset="85%" stopColor="rgba(0,0,0,0)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0.4)" />
          </linearGradient>
        </defs>
        <rect x={x + ixLeft * 0.45} y={y + h - 0.5} width={w - (ixLeft + ixRight) * 0.45}
          height={Math.max(2.5, h * 0.04)} fill={pal.shadow} fillOpacity={0.22} />
        <path d={`${outer} ${inner}`} fillRule="evenodd" fill={pal.returnLit}
          stroke={pal.ink} strokeWidth={0.9} />
        <g clipPath={`url(#${clipId})`}>
          <path d={`${outer} ${inner}`} fillRule="evenodd" fill={`url(#grad-curve-${uid})`} />
          {plainSoffit && (
            <rect x={x} y={y} width={w} height={iyTop + Math.min(h * 0.12, 10)} fill={pal.returnShaded} />
          )}
          {!plainSoffit && (
            <>
              <rect x={x} y={y} width={w} height={iyTop + Math.min(h * 0.12, 10)} fill={pal.soffit} />
              {Array.from({ length: plankCount - 1 }, (_, i) => {
                const t = (i + 1) / plankCount;
                return (
                  <line key={`cp-${i}`} x1={x + w * t} y1={y} x2={bx + bw * t} y2={by}
                    stroke={pal.soffitGrain} strokeWidth={0.65} strokeOpacity={0.55} />
                );
              })}
            </>
          )}
          {showLeds && ledFracs.map((f, i) => {
            const lx = x + w * f;
            const ly = y + iyTop * 0.52;
            return (
              <g key={`cled-${i}`}>
                <ellipse cx={lx} cy={ly} rx={ledRx * 1.4} ry={ledRy * 1.4} fill="#111" />
                <ellipse cx={lx} cy={ly} rx={ledRx} ry={ledRy}
                  fill={isDusk ? '#FFF6D8' : '#FBE8BE'} stroke={pal.ink} strokeWidth={0.65} />
              </g>
            );
          })}
        </g>
        <path d={inner} fill={pal.back} />
        {children}
        <g clipPath={`url(#${innerClipId})`} pointerEvents="none">
          <path
            d={`${inner} ${recessShapePath(shape, bx + castDx, by + castDy, bw, bh)}`}
            fillRule="evenodd" fill={pal.shadow} fillOpacity={shade * 0.72} style={{ mixBlendMode: 'multiply' }} />
        </g>
        <path d={inner} fill="none" stroke="#14110D" strokeOpacity={0.6} strokeWidth={1.25} />
        {showFrontRailing && (
          <g data-recess-front-railing="true" clipPath={`url(#${clipId})`}>
            <rect x={x + 2} y={y + h - railH} width={w - 4} height={railH - 3}
              fill={pal.glass} fillOpacity={isClay ? 0.42 : 0.26} stroke={pal.ink} strokeWidth={1} />
            <rect x={x} y={y + h - railH - 2.4} width={w} height={3} fill="#32363C" />
            <rect x={x} y={y + h - 3.2} width={w} height={3.2} fill="#4C5056" />
          </g>
        )}
        <path d={outer} fill="none" stroke={pal.ink} strokeWidth={2.0} />
      </g>
    );
  }

  const castShadowPoly = sunFromLeft
    ? `${bx},${by} ${bx + bw},${by} ${bx + bw},${by + castH} ${bx + castW},${by + castH} ${bx + castW},${by + bh} ${bx},${by + bh}`
    : `${bx},${by} ${bx + bw},${by} ${bx + bw},${by + bh} ${bx + bw - castW},${by + bh} ${bx + bw - castW},${by + castH} ${bx},${by + castH}`;

  return (
    <g data-recess-box={kind} data-recess-depth={depth}>
      <defs>
        <linearGradient id={`grad-soffit-${uid}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="rgba(0,0,0,0.5)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0)" />
        </linearGradient>
        <linearGradient id={`grad-left-${uid}`} x1="1" y1="0" x2="0" y2="0">
          <stop offset="0%" stopColor="rgba(0,0,0,0.5)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0)" />
        </linearGradient>
        <linearGradient id={`grad-right-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="rgba(0,0,0,0.5)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0)" />
        </linearGradient>
        <linearGradient id={`grad-floor-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(0,0,0,0.5)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0)" />
        </linearGradient>
      </defs>
      <rect x={x + ixLeft * 0.45} y={y + h - 0.5} width={w - (ixLeft + ixRight) * 0.45}
        height={Math.max(2.6, h * 0.04)} fill={pal.shadow} fillOpacity={0.22} />
      <rect x={x + ixLeft} y={y + h + Math.max(2, h * 0.028)} width={w - ixLeft - ixRight}
        height={Math.max(1.8, h * 0.025)} fill={pal.shadow} fillOpacity={0.11} />
      <rect x={bx - 1} y={by - 1} width={bw + 2} height={bh + 2} fill={pal.back} />
      
      {/* Top Soffit */}
      <polygon points={`${x},${y} ${x + w},${y} ${bx + bw},${by} ${bx},${by}`}
        fill={plainSoffit ? pal.returnShaded : pal.soffit} stroke={pal.ink} strokeWidth={0.95} />
      <polygon points={`${x},${y} ${x + w},${y} ${bx + bw},${by} ${bx},${by}`}
        fill={`url(#grad-soffit-${uid})`} />
      {!plainSoffit && Array.from({ length: plankCount }, (_, i) => {
        const t1 = i / plankCount;
        const t2 = (i + 1) / plankCount;
        return (
          <g key={`sg${i}`}>
            <polygon points={`${x + w * t1},${y} ${x + w * t2},${y} ${bx + bw * t2},${by} ${bx + bw * t1},${by}`}
              fill={i % 2 === 0 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.04)'} />
            {i > 0 && (
              <line x1={x + w * t1} y1={y} x2={bx + bw * t1} y2={by}
                stroke={pal.soffitGrain} strokeWidth={0.65} strokeOpacity={0.55} />
            )}
          </g>
        );
      })}
      
      {showLeds && ledFracs.map((f, i) => {
        const lx = x + w * f;
        const ly = y + iyTop * 0.52;
        return (
          <g key={`rled-${i}`}>
            {isDusk && (
              <ellipse cx={lx} cy={ly + iyTop * 0.2} rx={ledRx * 2.4} ry={ledRy * 2.6}
                fill="#FFD58A" fillOpacity={0.22} pointerEvents="none" />
            )}
            <ellipse cx={lx} cy={ly} rx={ledRx * 1.4} ry={ledRy * 1.4} fill="#111" />
            <ellipse cx={lx} cy={ly} rx={ledRx} ry={ledRy}
              fill={isDusk ? '#FFF7DC' : '#FBE8BE'} stroke={pal.ink} strokeWidth={0.65} />
          </g>
        );
      })}

      {/* Left Cheek */}
      <polygon points={`${x},${y} ${bx},${by} ${bx},${by + bh} ${x},${y + h}`}
        fill={sunFromLeft ? pal.returnShaded : pal.returnLit} stroke={pal.ink} strokeWidth={0.95} />
      <polygon points={`${x},${y} ${bx},${by} ${bx},${by + bh} ${x},${y + h}`}
        fill={`url(#grad-left-${uid})`} />
      <polygon points={`${x},${y} ${bx},${by} ${bx},${by + bh} ${x},${y + h}`}
        fill={pal.shadow} fillOpacity={leftShadeOp} />

      {/* Right Cheek */}
      <polygon points={`${x + w},${y} ${bx + bw},${by} ${bx + bw},${by + bh} ${x + w},${y + h}`}
        fill={sunFromLeft ? pal.returnLit : pal.returnShaded} stroke={pal.ink} strokeWidth={0.95} />
      <polygon points={`${x + w},${y} ${bx + bw},${by} ${bx + bw},${by + bh} ${x + w},${y + h}`}
        fill={`url(#grad-right-${uid})`} />
      <polygon points={`${x + w},${y} ${bx + bw},${by} ${bx + bw},${by + bh} ${x + w},${y + h}`}
        fill={pal.shadow} fillOpacity={rightShadeOp} />

      {/* Floor */}
      <polygon points={`${x},${y + h} ${x + w},${y + h} ${bx + bw},${by + bh} ${bx},${by + bh}`}
        fill={pal.floor} stroke={pal.ink} strokeWidth={0.95} />
      <polygon points={`${x},${y + h} ${x + w},${y + h} ${bx + bw},${by + bh} ${bx},${by + bh}`}
        fill={`url(#grad-floor-${uid})`} />
      {Array.from({ length: 5 }, (_, i) => {
        const t = (i + 1) / 6;
        return (
          <line key={`fl${i}`} x1={x + w * t} y1={y + h} x2={bx + bw * t} y2={by + bh}
            stroke={pal.floorJoint} strokeWidth={0.6} strokeOpacity={0.5} />
        );
      })}

      {children}

      <polygon points={castShadowPoly} fill={pal.shadow}
        fillOpacity={shade * 0.7} style={{ mixBlendMode: 'multiply' }} pointerEvents="none" />
      <rect x={bx} y={by} width={bw} height={bh} fill="none"
        stroke="#14110D" strokeOpacity={0.58} strokeWidth={1.25} />
      
      {showFrontRailing && (
        <g data-recess-front-railing="true">
          <rect x={x + 2} y={y + h - railH} width={w - 4} height={railH - 3}
            fill={pal.glass} fillOpacity={isClay ? 0.42 : 0.26} stroke={pal.ink} strokeWidth={1} />
          {!isClay && (
            <polygon
              points={`${x + w * 0.1},${y + h - railH} ${x + w * 0.3},${y + h - railH} ${x + w * 0.16},${y + h - 3} ${x + 2},${y + h - 3}`}
              fill="#FFFFFF" fillOpacity={0.28} />
          )}
          <line x1={x + w * 0.62} y1={y + h - railH * 0.35}
            x2={x + w * 0.72} y2={y + h - railH * 0.78}
            stroke={pal.ink} strokeOpacity={0.35} strokeWidth={0.75} />
          <line x1={x + w * 0.66} y1={y + h - railH * 0.3}
            x2={x + w * 0.73} y2={y + h - railH * 0.62}
            stroke={pal.ink} strokeOpacity={0.28} strokeWidth={0.65} />
          <rect x={x} y={y + h - railH - 2.4} width={w} height={3} fill="#32363C" />
          <line x1={x + 1} y1={y + h - railH - 1.9} x2={x + w - 1} y2={y + h - railH - 1.9}
            stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={0.7} />
          <rect x={x} y={y + h - 3.2} width={w} height={3.2} fill="#4C5056" />
          {[0.25, 0.5, 0.75].map((t) => (
            <g key={t}>
              <line x1={x + w * t} y1={y + h - railH} x2={x + w * t} y2={y + h - 3}
                stroke={pal.ink} strokeWidth={0.8} strokeOpacity={0.6} />
              <rect x={x + w * t - 2} y={y + h - 6} width={4} height={3} fill="#2A2E34" />
            </g>
          ))}
        </g>
      )}
      {isGlass && !isClay && !/staircase/.test(k) && !showFrontRailing && (
        <g pointerEvents="none">
          <polygon
            points={`${bx + bw * 0.08},${by} ${bx + bw * 0.34},${by} ${bx + bw * 0.14},${by + bh} ${bx},${by + bh}`}
            fill="#FFFFFF" fillOpacity={0.18} />
          <line x1={bx + bw * 0.64} y1={by + bh * 0.38}
            x2={bx + bw * 0.78} y2={by + bh * 0.18}
            stroke={pal.ink} strokeOpacity={0.34} strokeWidth={0.75} />
          <line x1={bx + bw * 0.69} y1={by + bh * 0.42}
            x2={bx + bw * 0.8} y2={by + bh * 0.26}
            stroke={pal.ink} strokeOpacity={0.26} strokeWidth={0.65} />
        </g>
      )}
      <rect x={x} y={y} width={w} height={h} fill="none" stroke={pal.ink} strokeWidth={2.0} />
      <line x1={x + 1} y1={y + 1} x2={x + w - 1} y2={y + 1}
        stroke="#FFFFFF" strokeOpacity={0.65} strokeWidth={1.0} />
    </g>
  );
}
