/**
 * Stage 5 element artwork (own implementation, procedural SVG only —
 * no external assets): curtains + interior behind glass, deep window
 * reveals, and the upgraded AC outdoor unit. Shared by the mode-aware
 * hero renderer (archHeroElements, all 5 finish modes) and the flat
 * ElementDrawing fallback (library thumbnails, drop preview).
 */
import type { ReactNode } from 'react';
import type { RenderFinish2D } from '../lib/archDepthEngine';
import {
  CurtainStyle,
  DEFAULT_CURTAIN_STYLE,
  DEFAULT_REVEAL_DEPTH_INCHES,
  clampDivisions,
  clampRevealDepthInches,
} from '../lib/elements';

export interface Stage5Palette {
  clay: boolean;
  ink: string;
  drape: string;
  drapeDark: string;
  sheer: string;
  interiorWall: string;
  interiorShade: string;
  interiorAccent: string;
  glassSheen: string;
  frame: string;
  revealSoffit: string;
  revealLeft: string;
  revealRight: string;
  revealSill: string;
  surround: string;
  acBody: string;
  acShade: string;
  acDark: string;
  metal: string;
}

export function stage5Palette(
  mode: RenderFinish2D | undefined,
  color: string | undefined,
  drapeColor?: string
): Stage5Palette {
  const clay = mode === 'sketchup-clay' || (color ?? '').toUpperCase() === '#FFFFFF';
  if (clay) {
    return {
      clay: true,
      ink: '#3F454E',
      drape: '#8A919B',
      drapeDark: '#5E656F',
      sheer: '#E8EBEF',
      interiorWall: '#C9CED6',
      interiorShade: '#9AA1AB',
      interiorAccent: '#767D87',
      glassSheen: '#FFFFFF',
      frame: '#4E545E',
      revealSoffit: '#6E757F',
      revealLeft: '#9AA1AB',
      revealRight: '#EEF0F3',
      revealSill: '#DDE1E7',
      surround: '#FFFFFF',
      acBody: '#E9ECF0',
      acShade: '#B9BFC8',
      acDark: '#5E656F',
      metal: '#767D87',
    };
  }
  const warm = mode === 'warm-marker';
  const water = mode === 'watercolor-sheet';
  return {
    clay: false,
    ink: '#1D1A16',
    drape: drapeColor ?? '#A9714B',
    drapeDark: '#5C3D28',
    sheer: '#F7F2E7',
    interiorWall: warm ? '#EAD9BE' : water ? '#E4DCCB' : '#E8DCC8',
    interiorShade: '#B49B78',
    interiorAccent: '#7A5A3E',
    glassSheen: '#FFFFFF',
    frame: color && color !== '#F3EDE0' ? color : '#2E3237',
    revealSoffit: '#4A4036',
    revealLeft: '#8A7A64',
    revealRight: '#F1E9DA',
    revealSill: '#D8CDB8',
    surround: '#F4EFE4',
    acBody: color && color !== '#F3EDE0' ? color : '#F4EEE1',
    acShade: '#CFC6B4',
    acDark: '#453D33',
    metal: '#5C5245',
  };
}

function clipId(tag: string, x: number, y: number, w: number, h: number) {
  return (
    's5-' + tag + '-' + [x, y, w, h].map((v) => Math.round(v * 10)).join('-')
  ).replace(/[^a-zA-Z0-9-]/g, '');
}

/** Gathered drape panel path: full at rod, pinched at tieback, flare at hem. */
function drapePath(
  x: number,
  y: number,
  w: number,
  h: number,
  side: 'left' | 'right',
  gathered: boolean
): string {
  const tieY = y + h * 0.62;
  const pinch = gathered ? w * 0.58 : w * 0.86;
  if (side === 'left') {
    return [
      `M ${x} ${y}`,
      `L ${x + w} ${y}`,
      `C ${x + w * 0.92} ${y + h * 0.3}, ${x + pinch} ${tieY - h * 0.08}, ${x + pinch} ${tieY}`,
      `C ${x + pinch} ${tieY + h * 0.14}, ${x + w * 0.8} ${y + h * 0.86}, ${x + w * 0.88} ${y + h}`,
      `L ${x} ${y + h}`,
      'Z',
    ].join(' ');
  }
  const r = x + w;
  return [
    `M ${r} ${y}`,
    `L ${x} ${y}`,
    `C ${x + w * 0.08} ${y + h * 0.3}, ${r - pinch} ${tieY - h * 0.08}, ${r - pinch} ${tieY}`,
    `C ${r - pinch} ${tieY + h * 0.14}, ${x + w * 0.2} ${y + h * 0.86}, ${x + w * 0.12} ${y + h}`,
    `L ${r} ${y + h}`,
    'Z',
  ].join(' ');
}

export function CurtainInteriorSvg({
  x,
  y,
  width,
  height,
  pxPerInch,
  style = DEFAULT_CURTAIN_STYLE,
  palette,
  showBorder = true,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  pxPerInch: number;
  style?: CurtainStyle;
  palette: Stage5Palette;
  showBorder?: boolean;
}) {
  const p = palette;
  const uid = clipId('curtain', x, y, width, height);
  const rodY = y + Math.max(2.5, Math.min(6, 3.2 * pxPerInch));
  const rodH = Math.max(1.2, Math.min(2.6, 1.4 * pxPerInch));
  const top = rodY + rodH;
  const bodyH = Math.max(4, y + height - top);
  const closed = style === 'drapes';
  const open = style === 'open-drapes';
  const showSheer = style === 'sheer' || style === 'sheer-drapes';
  const showDrapes = style !== 'sheer';
  const drapeW = closed
    ? width * 0.52
    : open
      ? Math.min(width * 0.17, Math.max(6, 13 * pxPerInch))
      : Math.min(width * 0.23, Math.max(7, 17 * pxPerInch));

  const folds: ReactNode[] = [];
  if (showSheer && width > 10) {
    const foldW = Math.max(2.2, Math.min(5, 3.4 * pxPerInch));
    let i = 0;
    for (let fx = x + 1; fx < x + width - 1; fx += foldW, i++) {
      folds.push(
        <rect
          key={`sheer-${i}`}
          x={fx}
          y={top}
          width={foldW * 0.62}
          height={bodyH}
          fill={p.sheer}
          fillOpacity={i % 2 ? 0.34 : 0.52}
        />
      );
      folds.push(
        <line
          key={`sheer-l-${i}`}
          x1={fx + foldW * 0.62}
          y1={top}
          x2={fx + foldW * 0.62}
          y2={top + bodyH}
          stroke={p.interiorShade}
          strokeOpacity={0.28}
          strokeWidth={0.45}
        />
      );
    }
  }

  const drapePanel = (side: 'left' | 'right') => {
    const dx = side === 'left' ? x : x + width - drapeW;
    const foldW = Math.max(2, drapeW / 5);
    const stripes: ReactNode[] = [];
    for (let i = 0; i < 5; i++) {
      stripes.push(
        <rect
          key={`${side}-fold-${i}`}
          x={dx + i * foldW}
          y={top}
          width={foldW * 0.55}
          height={bodyH}
          fill={i % 2 ? '#000000' : '#FFFFFF'}
          fillOpacity={i % 2 ? 0.2 : 0.14}
        />
      );
    }
    const tieY = top + bodyH * 0.62;
    const pinch = closed ? drapeW * 0.86 : drapeW * 0.58;
    const tieX = side === 'left' ? x + pinch : x + width - pinch;
    return (
      <g key={side}>
        <clipPath id={`${uid}-${side}`}>
          <path d={drapePath(dx, top, drapeW, bodyH, side, !closed)} />
        </clipPath>
        <path
          d={drapePath(dx, top, drapeW, bodyH, side, !closed)}
          fill={p.drape}
          stroke={p.ink}
          strokeOpacity={0.45}
          strokeWidth={0.6}
        />
        <g clipPath={`url(#${uid}-${side})`}>{stripes}</g>
        {!closed && width > 26 && (
          <g>
            <circle cx={tieX} cy={tieY} r={Math.max(1.4, 1.1 * pxPerInch)} fill={p.drapeDark} />
            <path
              d={`M ${tieX} ${tieY} q ${side === 'left' ? -3 : 3} ${bodyH * 0.07} ${side === 'left' ? -1.5 : 1.5} ${bodyH * 0.13}`}
              fill="none"
              stroke={p.drapeDark}
              strokeWidth={1}
            />
          </g>
        )}
      </g>
    );
  };

  const showInterior = style === 'open-drapes' && width > 30 && height > 30;
  return (
    <g data-element-shape="curtain-interior">
      <defs>
        <clipPath id={uid}>
          <rect x={x} y={y} width={width} height={height} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${uid})`}>
        {/* Interior room behind the glass */}
        <rect x={x} y={y} width={width} height={height} fill={p.interiorWall} />
        <rect x={x} y={y} width={width * 0.16} height={height} fill={p.interiorShade} fillOpacity={0.35} />
        <rect x={x + width * 0.84} y={y} width={width * 0.16} height={height} fill={p.interiorShade} fillOpacity={0.45} />
        <rect x={x} y={y} width={width} height={height * 0.14} fill={p.interiorShade} fillOpacity={0.3} />
        {showInterior && (
          <g>
            {/* Picture frame on the back wall */}
            <rect
              x={x + width * 0.38}
              y={y + height * 0.2}
              width={width * 0.24}
              height={height * 0.26}
              fill={p.sheer}
              fillOpacity={0.65}
              stroke={p.interiorAccent}
              strokeWidth={Math.max(1, 1.1 * pxPerInch)}
            />
            <polygon
              points={`${x + width * 0.41},${y + height * 0.43} ${x + width * 0.5},${y + height * 0.3} ${x + width * 0.55},${y + height * 0.37} ${x + width * 0.59},${y + height * 0.43}`}
              fill={p.interiorAccent}
              fillOpacity={0.4}
            />
            {/* Pendant light */}
            <line x1={x + width / 2} y1={y} x2={x + width / 2} y2={y + height * 0.13} stroke={p.interiorAccent} strokeWidth={0.8} />
            <polygon
              points={`${x + width / 2 - width * 0.045},${y + height * 0.19} ${x + width / 2 + width * 0.045},${y + height * 0.19} ${x + width / 2 + width * 0.02},${y + height * 0.13} ${x + width / 2 - width * 0.02},${y + height * 0.13}`}
              fill={p.interiorAccent}
            />
            <circle cx={x + width / 2} cy={y + height * 0.21} r={Math.max(2, width * 0.05)} fill={p.clay ? '#FFFFFF' : '#FFE3AC'} fillOpacity={0.5} />
            {/* Sofa back silhouette */}
            <rect
              x={x + width * 0.27}
              y={y + height * 0.76}
              width={width * 0.46}
              height={height * 0.24}
              rx={Math.min(6, height * 0.05)}
              fill={p.interiorAccent}
              fillOpacity={0.55}
            />
            <line x1={x + width * 0.42} y1={y + height * 0.78} x2={x + width * 0.42} y2={y + height} stroke={p.interiorWall} strokeOpacity={0.5} strokeWidth={1} />
            <line x1={x + width * 0.58} y1={y + height * 0.78} x2={x + width * 0.58} y2={y + height} stroke={p.interiorWall} strokeOpacity={0.5} strokeWidth={1} />
          </g>
        )}
        {/* Sheer folds */}
        {folds}
        {showSheer && (
          <line x1={x + 1} y1={y + height - Math.max(2, height * 0.045)} x2={x + width - 1} y2={y + height - Math.max(2, height * 0.045)} stroke={p.interiorShade} strokeOpacity={0.4} strokeWidth={0.7} />
        )}
        {/* Side drapes */}
        {showDrapes && drapePanel('left')}
        {showDrapes && drapePanel('right')}
        {/* Curtain rod, rings, finials */}
        <rect x={x - 1} y={rodY} width={width + 2} height={rodH} fill={p.metal} />
        {width > 24 &&
          Array.from({ length: Math.max(4, Math.min(12, Math.round(width / (7 * Math.max(pxPerInch, 0.4))))) }).map((_, i, arr) => (
            <circle
              key={`ring-${i}`}
              cx={x + ((i + 0.5) / arr.length) * width}
              cy={rodY + rodH / 2}
              r={Math.max(1.1, rodH * 0.85)}
              fill="none"
              stroke={p.metal}
              strokeWidth={0.7}
            />
          ))}
        <circle cx={x - 1.5} cy={rodY + rodH / 2} r={Math.max(1.6, rodH * 1.15)} fill={p.metal} />
        <circle cx={x + width + 1.5} cy={rodY + rodH / 2} r={Math.max(1.6, rodH * 1.15)} fill={p.metal} />
        {/* Glass in front: diagonal sky sheen + top shade */}
        <polygon
          points={`${x + width * 0.1},${y} ${x + width * 0.34},${y} ${x + width * 0.16},${y + height} ${x},${y + height}`}
          fill={p.glassSheen}
          fillOpacity={p.clay ? 0.1 : 0.16}
        />
        <polygon
          points={`${x},${y} ${x + width},${y} ${x + width},${y + height * 0.16} ${x},${y + height * 0.08}`}
          fill="#1D1914"
          fillOpacity={0.14}
        />
      </g>
      {showBorder && (
        <rect x={x} y={y} width={width} height={height} fill="none" stroke={p.ink} strokeOpacity={0.55} strokeWidth={0.9} />
      )}
    </g>
  );
}

export function DeepRevealWindowSvg({
  x,
  y,
  width,
  height,
  pxPerInch,
  palette,
  curtainStyle = DEFAULT_CURTAIN_STYLE,
  revealDepthInches = DEFAULT_REVEAL_DEPTH_INCHES,
  divisions = 2,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  pxPerInch: number;
  palette: Stage5Palette;
  curtainStyle?: CurtainStyle;
  revealDepthInches?: number;
  divisions?: number;
}) {
  const p = palette;
  const depth = clampRevealDepthInches(revealDepthInches);
  // Reveal inset in px: half the true depth projected (45°-ish read),
  // capped so the glass always keeps most of the opening.
  const r = Math.max(
    3.5,
    Math.min(width * 0.2, height * 0.18, depth * pxPerInch * 0.5)
  );
  const ix = x + r;
  const iy = y + r;
  const iw = Math.max(4, width - r * 2);
  const ih = Math.max(4, height - r * 1.7);
  const frameT = Math.max(1.4, Math.min(4, 1.9 * pxPerInch));
  const cols = clampDivisions(divisions);
  const sillH = Math.max(2.2, Math.min(5, 2.4 * pxPerInch));
  return (
    <g data-element-shape="deep-reveal-window">
      {/* Masonry surround at the wall face */}
      <rect x={x} y={y} width={width} height={height} fill={p.surround} stroke={p.ink} strokeOpacity={0.6} strokeWidth={0.9} />
      {/* Splayed reveal: dark soffit, shaded left jamb, sunlit right jamb */}
      <polygon points={`${x},${y} ${x + width},${y} ${ix + iw},${iy} ${ix},${iy}`} fill={p.revealSoffit} />
      <polygon points={`${x},${y} ${ix},${iy} ${ix},${iy + ih} ${x},${y + height - sillH}`} fill={p.revealLeft} />
      <polygon points={`${x + width},${y} ${x + width},${y + height - sillH} ${ix + iw},${iy + ih} ${ix + iw},${iy}`} fill={p.revealRight} stroke={p.ink} strokeOpacity={0.25} strokeWidth={0.5} />
      <polygon points={`${x},${y + height - sillH} ${ix},${iy + ih} ${ix + iw},${iy + ih} ${x + width},${y + height - sillH}`} fill={p.revealSill} />
      {/* Reveal step line halfway back (true depth read) */}
      <rect
        x={x + r * 0.5}
        y={y + r * 0.5}
        width={Math.max(2, width - r)}
        height={Math.max(2, height - sillH - r * 0.85)}
        fill="none"
        stroke={p.ink}
        strokeOpacity={0.28}
        strokeWidth={0.6}
      />
      {/* Frame + curtained glass at the back of the reveal */}
      <rect x={ix - frameT * 0.4} y={iy - frameT * 0.4} width={iw + frameT * 0.8} height={ih + frameT * 0.8} fill={p.frame} />
      <CurtainInteriorSvg
        x={ix + frameT * 0.6}
        y={iy + frameT * 0.6}
        width={Math.max(3, iw - frameT * 1.2)}
        height={Math.max(3, ih - frameT * 1.2)}
        pxPerInch={pxPerInch}
        style={curtainStyle}
        palette={p}
        showBorder={false}
      />
      {cols > 1 &&
        Array.from({ length: cols - 1 }).map((_, i) => {
          const mx = ix + ((i + 1) * iw) / cols;
          return (
            <g key={`mull-${i}`}>
              <rect x={mx - frameT * 0.42} y={iy} width={frameT * 0.84} height={ih} fill={p.frame} />
              <line x1={mx - frameT * 0.42 + 0.4} y1={iy} x2={mx - frameT * 0.42 + 0.4} y2={iy + ih} stroke="#FFFFFF" strokeOpacity={0.2} strokeWidth={0.45} />
            </g>
          );
        })}
      {/* Interior cast shadow from the deep soffit */}
      <polygon
        points={`${ix},${iy} ${ix + iw},${iy} ${ix + iw},${iy + ih * 0.2} ${ix + iw * 0.3},${iy + ih * 0.34} ${ix},${iy + ih * 0.42}`}
        fill="#1D1914"
        fillOpacity={0.16}
      />
      {/* Projecting sill with drip groove */}
      <rect x={x - sillH * 0.7} y={y + height - sillH} width={width + sillH * 1.4} height={sillH} fill={p.revealSill} stroke={p.ink} strokeOpacity={0.55} strokeWidth={0.7} />
      <line x1={x - sillH * 0.4} y1={y + height - sillH * 0.32} x2={x + width + sillH * 0.4} y2={y + height - sillH * 0.32} stroke={p.ink} strokeOpacity={0.35} strokeWidth={0.55} />
    </g>
  );
}

export function AcOutdoorUnitSvg({
  x,
  y,
  width,
  height,
  pxPerInch,
  palette,
  isThumbnail = false,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  pxPerInch: number;
  palette: Stage5Palette;
  isThumbnail?: boolean;
}) {
  const p = palette;
  const bracketH = Math.max(isThumbnail ? 2.2 : 4.2, height * 0.15);
  const boxH = Math.max(6, height - bracketH);
  const lidH = Math.max(isThumbnail ? 1.4 : 2.4, boxH * 0.09);
  const sideW = Math.max(2, Math.min(width * 0.09, 3.2 * pxPerInch));
  const bodyW = width - sideW;
  const fanAreaW = bodyW * 0.68;
  const fanCx = x + fanAreaW * 0.5;
  const fanCy = y + lidH + (boxH - lidH) * 0.5;
  const fanR = Math.max(2.5, Math.min(fanAreaW * 0.4, (boxH - lidH) * 0.42));
  const panelX = x + fanAreaW;
  const panelW = Math.max(3, bodyW - fanAreaW);
  const bracketW = Math.max(isThumbnail ? 1.4 : 2.8, width * 0.055);
  const sw = isThumbnail ? 0.8 : 1.0;
  const brackets = [x + width * 0.14, x + width * 0.82 - bracketW];
  return (
    <g data-element-shape="ac-outdoor-unit">
      {/* Cast shadow on the wall, down-right */}
      <polygon
        points={`${x + width},${y + 3} ${x + width + sideW + 3},${y + 6} ${x + width + sideW + 3},${y + height + 3} ${x + 4},${y + height + 3} ${x + 4},${y + height}`}
        fill="#1D1914"
        fillOpacity={0.14}
      />
      {/* Wall plates + L-brackets + diagonal struts + feet */}
      {brackets.map((bx, i) => (
        <g key={`br-${i}`}>
          <rect x={bx - bracketW * 0.35} y={y + boxH - bracketH * 0.4} width={bracketW * 1.7} height={bracketH * 1.35} fill={p.metal} stroke={p.ink} strokeOpacity={0.5} strokeWidth={0.55} />
          <rect x={bx} y={y + boxH} width={bracketW} height={bracketH} fill={p.metal} stroke={p.ink} strokeOpacity={0.5} strokeWidth={0.55} />
          <line x1={bx + bracketW / 2} y1={y + height - 0.5} x2={bx + bracketW * 2.1} y2={y + boxH + 0.5} stroke={p.metal} strokeWidth={Math.max(1, bracketW * 0.55)} />
          <rect x={bx - bracketW * 0.5} y={y + boxH - 1} width={bracketW * 2.2} height={Math.max(1.2, bracketH * 0.3)} fill={p.acDark} />
          <circle cx={bx + bracketW * 0.5} cy={y + boxH + bracketH * 0.45} r={Math.max(0.7, bracketW * 0.28)} fill={p.acShade} stroke={p.ink} strokeOpacity={0.5} strokeWidth={0.4} />
        </g>
      ))}
      {/* Refrigerant pipe pair + drain exiting the service side */}
      {!isThumbnail && (
        <g fill="none" strokeLinecap="round">
          <path d={`M ${x + bodyW - 1} ${y + boxH * 0.82} q ${sideW + 3} 1 ${sideW + 3} ${bracketH * 0.9}`} stroke={p.metal} strokeWidth={Math.max(1.2, 1.1 * pxPerInch)} />
          <path d={`M ${x + bodyW - 1} ${y + boxH * 0.9} q ${sideW + 1.5} 1 ${sideW + 1.5} ${bracketH * 0.75}`} stroke={p.acShade} strokeWidth={Math.max(1, 0.9 * pxPerInch)} />
        </g>
      )}
      {/* Right side return face (true depth) with coil fins */}
      <polygon
        points={`${x + bodyW},${y} ${x + width},${y + sideW * 0.55} ${x + width},${y + boxH + sideW * 0.55} ${x + bodyW},${y + boxH}`}
        fill={p.acShade}
        stroke={p.ink}
        strokeOpacity={0.55}
        strokeWidth={0.7}
      />
      {!isThumbnail &&
        [0.24, 0.42, 0.6, 0.78].map((f, i) => (
          <line
            key={`coil-${i}`}
            x1={x + bodyW + sideW * 0.18}
            y1={y + boxH * f + sideW * 0.1}
            x2={x + width - sideW * 0.15}
            y2={y + boxH * f + sideW * 0.45}
            stroke={p.acDark}
            strokeOpacity={0.45}
            strokeWidth={0.6}
          />
        ))}
      {/* Main cabinet + top lid overhang */}
      <rect x={x} y={y} width={bodyW} height={boxH} rx={isThumbnail ? 0.6 : 1.2} fill={p.acBody} stroke={p.ink} strokeWidth={sw} />
      <rect x={x - 0.8} y={y} width={bodyW + 1.6} height={lidH} rx={0.8} fill={p.acShade} stroke={p.ink} strokeOpacity={0.6} strokeWidth={0.65} />
      <line x1={panelX} y1={y + lidH} x2={panelX} y2={y + boxH} stroke={p.ink} strokeOpacity={0.4} strokeWidth={0.6} />
      {/* Fan cavity, blades, guard rings + spokes, hub */}
      <circle cx={fanCx} cy={fanCy} r={fanR} fill={p.acDark} fillOpacity={0.24} stroke={p.ink} strokeWidth={sw * 0.8} />
      {[0, 120, 240].map((deg) => {
        const a1 = ((deg - 22) * Math.PI) / 180;
        const a2 = ((deg + 24) * Math.PI) / 180;
        const bR = fanR * 0.86;
        const d = `M ${fanCx} ${fanCy} L ${(fanCx + Math.cos(a1) * bR).toFixed(2)} ${(fanCy + Math.sin(a1) * bR).toFixed(2)} A ${bR.toFixed(2)} ${bR.toFixed(2)} 0 0 1 ${(fanCx + Math.cos(a2) * bR).toFixed(2)} ${(fanCy + Math.sin(a2) * bR).toFixed(2)} Z`;
        return <path key={`blade-${deg}`} d={d} fill={p.acDark} fillOpacity={0.45} stroke={p.ink} strokeOpacity={0.5} strokeWidth={0.45} />;
      })}
      {[0.68, 0.42].map((f, i) =>
        isThumbnail && i === 1 ? null : (
          <circle key={`ring-${i}`} cx={fanCx} cy={fanCy} r={fanR * f} fill="none" stroke={p.ink} strokeOpacity={0.65} strokeWidth={0.55} />
        )
      )}
      {[0, 45, 90, 135].map((deg) => {
        const a = (deg * Math.PI) / 180;
        return (
          <line
            key={`spoke-${deg}`}
            x1={fanCx - Math.cos(a) * fanR}
            y1={fanCy - Math.sin(a) * fanR}
            x2={fanCx + Math.cos(a) * fanR}
            y2={fanCy + Math.sin(a) * fanR}
            stroke={p.ink}
            strokeOpacity={0.55}
            strokeWidth={0.5}
          />
        );
      })}
      <circle cx={fanCx} cy={fanCy} r={Math.max(1, fanR * 0.2)} fill={p.acBody} stroke={p.ink} strokeWidth={0.6} />
      {/* Service panel: rating plate, intake slots, valve caps */}
      <rect x={panelX + panelW * 0.18} y={y + lidH + (boxH - lidH) * 0.12} width={panelW * 0.64} height={(boxH - lidH) * 0.15} fill={p.acShade} stroke={p.ink} strokeOpacity={0.45} strokeWidth={0.55} />
      {[0.42, 0.52, 0.62].map((f, i) => (
        <line key={`slot-${i}`} x1={panelX + panelW * 0.18} y1={y + lidH + (boxH - lidH) * f} x2={panelX + panelW * 0.82} y2={y + lidH + (boxH - lidH) * f} stroke={p.ink} strokeOpacity={0.45} strokeWidth={0.65} />
      ))}
      {!isThumbnail &&
        [0.34, 0.66].map((f, i) => (
          <g key={`valve-${i}`}>
            <circle cx={panelX + panelW * f} cy={y + boxH - Math.max(2.4, boxH * 0.1)} r={Math.max(1.1, panelW * 0.11)} fill={p.metal} stroke={p.ink} strokeOpacity={0.6} strokeWidth={0.5} />
            <circle cx={panelX + panelW * f} cy={y + boxH - Math.max(2.4, boxH * 0.1)} r={Math.max(0.5, panelW * 0.045)} fill={p.acShade} />
          </g>
        ))}
      {/* Bottom seam + feet pads */}
      <line x1={x} y1={y + boxH - Math.max(1.4, boxH * 0.05)} x2={x + bodyW} y2={y + boxH - Math.max(1.4, boxH * 0.05)} stroke={p.ink} strokeOpacity={0.35} strokeWidth={0.55} />
    </g>
  );
}
