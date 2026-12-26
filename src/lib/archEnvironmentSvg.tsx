/**
 * 2D Architectural Environment & Atmosphere Layer for All 5 Live Studio Modes
 *
 * Scene-only layer: it deliberately does NOT paint the base paper/sky fill.
 * ArchPaperBackdrop owns the background and it stays exactly as-is.
 * Zero SVG <filter> IDs — live pan/zoom and PNG/SVG/A3 exports match.
 *
 * Wave 2 Upgrades:
 * - Added delicate desaturated flanking branching trees and low foreground hedge
 *   accents for `hand-rendered`, `architectural-ink`, and `warm-marker` modes
 *   when `showScene` is true.
 */

import { LightingMode2D, RenderFinish2D, getFinishTokens } from './archDepthEngine';
import { archSvgUrl, useArchSvgId } from './archMaterialsSvg';
import type { ElevationModel } from './elevation';

interface ArchEnvironmentBackdropProps {
  width: number;
  height: number;
  buildingLeft: number;
  buildingRight: number;
  buildingW?: number;
  groundY: number;
  parapetTopY: number;
  pxPerInch?: number;
  floorYs?: number[];
  mode: RenderFinish2D;
  lightingMode?: LightingMode2D;
  showScene?: boolean;
}

function ArchPalmTree({
  x, groundY, height, lean = 1, opacity = 0.92,
}: { x: number; groundY: number; height: number; lean?: 1 | -1; opacity?: number; }) {
  const crownX = x + lean * height * 0.12;
  const crownY = groundY - height;
  const trunkW = Math.max(3, height * 0.036);
  const fronds = [
    { angle: -158, len: 0.34, droop: 0.14, fill: '#4A6241' },
    { angle: -128, len: 0.38, droop: 0.12, fill: '#5A744E' },
    { angle: -96, len: 0.36, droop: 0.08, fill: '#6B855C' },
    { angle: -64, len: 0.38, droop: 0.11, fill: '#556E4A' },
    { angle: -26, len: 0.35, droop: 0.15, fill: '#475E3E' },
    { angle: 162, len: 0.28, droop: 0.16, fill: '#3E5436' },
    { angle: 16, len: 0.29, droop: 0.16, fill: '#3E5436' },
  ];
  return (
    <g pointerEvents="none" opacity={opacity}>
      <path d={`M ${(x - trunkW * 0.65).toFixed(1)} ${groundY.toFixed(1)} Q ${(x + lean * height * 0.04).toFixed(1)} ${(groundY - height * 0.5).toFixed(1)} ${(crownX - trunkW * 0.26).toFixed(1)} ${crownY.toFixed(1)} L ${(crownX + trunkW * 0.26).toFixed(1)} ${crownY.toFixed(1)} Q ${(x + lean * height * 0.06 + trunkW * 0.4).toFixed(1)} ${(groundY - height * 0.5).toFixed(1)} ${(x + trunkW * 0.65).toFixed(1)} ${groundY.toFixed(1)} Z`} fill="#75685A" />
      {fronds.map((f, idx) => {
        const rad = (f.angle * Math.PI) / 180;
        const len = height * f.len;
        const endX = crownX + Math.cos(rad) * len;
        const endY = crownY + Math.sin(rad) * len + height * f.droop;
        const midX = crownX + Math.cos(rad) * len * 0.55;
        const midY = crownY + Math.sin(rad) * len * 0.55 - height * 0.03;
        const leafletCount = 26;
        return (
          <g key={`palm-f-${idx}`}>
            <path d={`M ${crownX.toFixed(1)} ${crownY.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`} fill="none" stroke={f.fill} strokeWidth={1.35} strokeLinecap="round" />
            {Array.from({ length: leafletCount }).map((__, li) => {
              const t = (li + 1) / (leafletCount + 1);
              const inv = 1 - t;
              const px = inv * inv * crownX + 2 * inv * t * midX + t * t * endX;
              const py = inv * inv * crownY + 2 * inv * t * midY + t * t * endY;
              const leafLen = Math.max(5, len * 0.30 * Math.sin(t * Math.PI));
              return <path key={`pl-${idx}-${li}`} d={`M ${px.toFixed(1)} ${py.toFixed(1)} L ${(px + Math.cos(rad + 0.5) * leafLen * 0.5).toFixed(1)} ${(py + leafLen).toFixed(1)} L ${(px + Math.cos(rad) * 2.2).toFixed(1)} ${(py + 1.2).toFixed(1)} Z`} fill={f.fill} />;
            })}
          </g>
        );
      })}
    </g>
  );
}

function ArchWatercolorBranchTree({
  x, groundY, height, mirror = false, tone = 'watercolor',
}: { x: number; groundY: number; height: number; mirror?: boolean; tone?: 'watercolor' | 'photoreal' | 'ink'; }) {
  const s = mirror ? -1 : 1;
  const trunkColor = tone === 'photoreal' ? '#585148' : tone === 'ink' ? '#7A756D' : '#5E5B55';
  const leafDark = tone === 'photoreal' ? '#38512F' : tone === 'ink' ? '#8C8F86' : '#7E8278';
  const leafMid = tone === 'photoreal' ? '#5E7A55' : tone === 'ink' ? '#A3A69D' : '#969A90';
  const leafLight = tone === 'photoreal' ? '#79956D' : tone === 'ink' ? '#B8BBB2' : '#AEB2A8';
  const twigs = [
    { x1: 0, y1: 0.42, x2: -0.22, y2: 0.72 }, { x1: 0, y1: 0.48, x2: 0.2, y2: 0.78 },
    { x1: -0.1, y1: 0.58, x2: -0.34, y2: 0.76 }, { x1: 0.08, y1: 0.62, x2: 0.32, y2: 0.74 },
    { x1: 0, y1: 0.55, x2: -0.06, y2: 0.92 }, { x1: 0.02, y1: 0.68, x2: 0.16, y2: 0.94 },
  ];
  const clusters = [
    { ox: -0.28, oy: 0.74, r: 0.18, c: leafDark }, { ox: -0.14, oy: 0.84, r: 0.2, c: leafMid },
    { ox: 0.04, oy: 0.9, r: 0.21, c: leafLight }, { ox: 0.22, oy: 0.82, r: 0.19, c: leafMid },
    { ox: 0.28, oy: 0.7, r: 0.16, c: leafDark }, { ox: -0.02, oy: 0.72, r: 0.18, c: leafDark },
  ];
  return (
    <g pointerEvents="none" transform={`translate(${x.toFixed(1)}, ${groundY.toFixed(1)}) scale(${s}, 1)`} opacity={tone === 'watercolor' ? 0.82 : tone === 'ink' ? 0.42 : 0.95}>
      <path d={`M -2.4 0 L -1.2 ${(-height * 0.55).toFixed(1)} L 1.1 ${(-height * 0.55).toFixed(1)} L 2.8 0 Z`} fill={trunkColor} />
      {twigs.map((tw, idx) => (
        <line key={`tw-${idx}`} x1={(tw.x1 * height).toFixed(1)} y1={(-tw.y1 * height).toFixed(1)} x2={(tw.x2 * height).toFixed(1)} y2={(-tw.y2 * height).toFixed(1)} stroke={trunkColor} strokeWidth={idx < 2 ? 1.5 : 0.95} strokeLinecap="round" />
      ))}
      {clusters.map((cl, ci) => {
        const cx = cl.ox * height;
        const cy = -cl.oy * height;
        const rad = cl.r * height;
        return (
          <g key={`wc-cl-${ci}`} opacity={0.86}>
            {Array.from({ length: 34 }).map((__, li) => {
              const ang = (li / 34) * Math.PI * 2 + ci * 0.7;
              const d = rad * (0.28 + ((li * 37) % 10) * 0.065);
              const lx = cx + Math.cos(ang) * d;
              const ly = cy + Math.sin(ang) * d * 0.72;
              const lw = Math.max(2.6, rad * 0.24);
              const lh = Math.max(1.5, lw * 0.55);
              return <path key={`wl-${ci}-${li}`} d={`M ${(lx - lw).toFixed(1)} ${ly.toFixed(1)} Q ${lx.toFixed(1)} ${(ly - lh).toFixed(1)} ${(lx + lw).toFixed(1)} ${ly.toFixed(1)} Q ${lx.toFixed(1)} ${(ly + lh).toFixed(1)} ${(lx - lw).toFixed(1)} ${ly.toFixed(1)} Z`} fill={cl.c} opacity={0.55 + ((li * 29) % 10) * 0.05} />;
            })}
          </g>
        );
      })}
    </g>
  );
}

export function ArchEnvironmentBackdrop({
  width, height, buildingLeft, buildingRight, buildingW, groundY,
  parapetTopY, floorYs = [], mode, lightingMode = 'day', showScene = true,
}: ArchEnvironmentBackdropProps) {
  const uid = useArchSvgId();
  const bw = buildingW ?? buildingRight - buildingLeft;
  const bldgH = Math.max(80, groundY - parapetTopY);
  const isDusk = mode !== 'sketchup-clay' && lightingMode === 'dusk';
  
  if (!showScene) return null;

  return (
    <g pointerEvents="none">
      {mode === 'watercolor-sheet' && (
        <g>
          <path d={`M ${(buildingLeft - bw * 0.36).toFixed(1)} ${groundY.toFixed(1)} Q ${(buildingLeft - bw * 0.42).toFixed(1)} ${(parapetTopY + bldgH * 0.25).toFixed(1)} ${(buildingLeft - bw * 0.18).toFixed(1)} ${(parapetTopY + bldgH * 0.08).toFixed(1)} Q ${(buildingLeft + bw * 0.14).toFixed(1)} ${(parapetTopY - bldgH * 0.16).toFixed(1)} ${(buildingLeft + bw * 0.48).toFixed(1)} ${(parapetTopY - bldgH * 0.12).toFixed(1)} Q ${(buildingRight + bw * 0.08).toFixed(1)} ${(parapetTopY - bldgH * 0.14).toFixed(1)} ${(buildingRight + bw * 0.24).toFixed(1)} ${(parapetTopY + bldgH * 0.14).toFixed(1)} Q ${(buildingRight + bw * 0.38).toFixed(1)} ${(parapetTopY + bldgH * 0.34).toFixed(1)} ${(buildingRight + bw * 0.32).toFixed(1)} ${groundY.toFixed(1)} Z`} fill={archSvgUrl(uid, 'arch-watercolor-wash')} fillOpacity={0.8} />
          {buildingLeft > 42 && <ArchWatercolorBranchTree x={buildingLeft - Math.max(26, bw * 0.11)} groundY={groundY} height={bldgH * 0.56} tone="watercolor" />}
          {width - buildingRight > 42 && <ArchWatercolorBranchTree x={buildingRight + Math.max(30, bw * 0.13)} groundY={groundY} height={bldgH * 0.66} mirror tone="watercolor" />}
        </g>
      )}

      {mode === 'photoreal-daylight' && (
        <g>
          {isDusk ? (
            <rect x={0} y={0} width={width} height={Math.max(60, groundY)} fill={archSvgUrl(uid, 'arch-sky-dusk')} />
          ) : lightingMode === 'golden-hour' ? (
            <rect x={0} y={0} width={width} height={Math.max(60, groundY)} fill={archSvgUrl(uid, 'arch-sky-golden')} fillOpacity={0.55} />
          ) : null}
          <rect x={0} y={groundY} width={width} height={Math.max(0, height - groundY)} fill={isDusk ? '#262E3D' : '#D9DEDD'} />
          {!isDusk && (
            <g>
              <polygon points={`0,${groundY} ${buildingLeft},${groundY} ${buildingLeft-bw*0.16},${height} 0,${height}`} fill="#7C9A68" fillOpacity={0.55}/>
              <polygon points={`${buildingRight},${groundY} ${width},${groundY} ${width},${height} ${buildingRight+bw*0.16},${height}`} fill="#7C9A68" fillOpacity={0.55}/>
              <polygon points={`${buildingLeft},${groundY} ${buildingRight},${groundY} ${buildingRight+bw*0.16},${height} ${buildingLeft-bw*0.16},${height}`} fill="#CFCBC2" fillOpacity={0.8}/>
              {[0.25,0.5,0.75].map(f=><line key={f} x1={buildingLeft-bw*0.16*f} y1={groundY+(height-groundY)*f} x2={buildingRight+bw*0.16*f} y2={groundY+(height-groundY)*f} stroke="#9A958A" strokeOpacity={0.35}/>)}
            </g>
          )}
          <rect x={0} y={groundY - Math.min(46, bldgH * 0.18)} width={Math.max(0, buildingLeft + 8)} height={Math.min(46, bldgH * 0.18)} fill={isDusk ? '#1D2922' : '#566E49'} fillOpacity={0.34} />
          <rect x={buildingRight - 8} y={groundY - Math.min(46, bldgH * 0.18)} width={Math.max(0, width - buildingRight + 8)} height={Math.min(46, bldgH * 0.18)} fill={isDusk ? '#1D2922' : '#566E49'} fillOpacity={0.34} />
          {buildingLeft > 42 && (
            <>
              <ArchPalmTree x={buildingLeft - Math.max(28, bw * 0.14)} groundY={groundY} height={bldgH * 0.52} lean={-1} />
              <ArchWatercolorBranchTree x={buildingLeft - Math.max(54, bw * 0.26)} groundY={groundY} height={bldgH * 0.44} tone="photoreal" />
            </>
          )}
          {width - buildingRight > 42 && (
            <>
              <ArchPalmTree x={buildingRight + Math.max(28, bw * 0.14)} groundY={groundY} height={bldgH * 0.48} lean={1} />
              <ArchWatercolorBranchTree x={buildingRight + Math.max(56, bw * 0.26)} groundY={groundY} height={bldgH * 0.5} mirror tone="photoreal" />
            </>
          )}
        </g>
      )}

      {/* Wave 2: Flanking trees and hedges for drafted modes */}
      {(mode === 'hand-rendered' || mode === 'architectural-ink' || mode === 'warm-marker') && (
        <g>
          {mode === 'warm-marker' && (
            <rect x={Math.max(12, buildingLeft - bw * 0.24)} y={groundY} width={Math.min(width - 24, bw * 1.48)} height={28} fill={archSvgUrl(uid, 'arch-marker-ground-wash')} />
          )}
          
          <rect x={0} y={groundY - Math.min(24, bldgH * 0.1)} width={Math.max(0, buildingLeft + 4)} height={Math.min(24, bldgH * 0.1)} fill="#8C8F86" fillOpacity={0.15} />
          <rect x={buildingRight - 4} y={groundY - Math.min(24, bldgH * 0.1)} width={Math.max(0, width - buildingRight + 4)} height={Math.min(24, bldgH * 0.1)} fill="#8C8F86" fillOpacity={0.15} />
          
          {buildingLeft > 36 && <ArchWatercolorBranchTree x={buildingLeft - Math.max(26, bw * 0.11)} groundY={groundY} height={bldgH * 0.56} tone="ink" />}
          {width - buildingRight > 36 && <ArchWatercolorBranchTree x={buildingRight + Math.max(30, bw * 0.13)} groundY={groundY} height={bldgH * 0.66} mirror tone="ink" />}

          {mode === 'warm-marker' && (
            <g stroke="#9E907C" strokeWidth={0.85} strokeOpacity={0.72}>
              {[parapetTopY, ...floorYs, groundY].map((yPos, idx) => (
                <g key={`wm-h-${idx}`}>
                  <line x1={buildingLeft - 38} y1={yPos} x2={buildingLeft + 6} y2={yPos} />
                  <line x1={buildingRight - 6} y1={yPos} x2={buildingRight + 30} y2={yPos} />
                </g>
              ))}
              {[0, 0.34, 0.68, 1].map((frac, idx) => {
                const vx = buildingLeft + bw * frac;
                return <line key={`wm-v-${idx}`} x1={vx} y1={Math.max(14, parapetTopY - 38)} x2={vx} y2={parapetTopY + 6} />;
              })}
              <ellipse cx={buildingLeft + bw / 2} cy={groundY + 7} rx={bw * 0.56} ry={7} fill="#6C5B46" fillOpacity={0.12} stroke="none" />
            </g>
          )}
        </g>
      )}
    </g>
  );
}

interface ArchEnvironmentForegroundProps {
  model: ElevationModel;
  buildingLeft: number;
  buildingRight: number;
  buildingW: number;
  groundY: number;
  parapetTopY: number;
  pxPerInch: number;
  mode: RenderFinish2D;
  showScene: boolean;
  yAt: (inchesAboveGround: number) => number;
}

export function ArchEnvironmentForeground({
  model, buildingLeft, buildingRight, buildingW, parapetTopY, mode, yAt,
}: ArchEnvironmentForegroundProps) {
  const tokens = getFinishTokens(mode);
  if (!tokens.showDraftingTicks) return null;
  return (
    <g pointerEvents="none" stroke="#5A4E40" strokeOpacity={0.34} strokeWidth={0.65}>
      <line x1={buildingLeft} y1={parapetTopY - 26} x2={buildingLeft} y2={parapetTopY + 4} />
      <line x1={buildingRight} y1={parapetTopY - 26} x2={buildingRight} y2={parapetTopY + 4} />
      <line x1={buildingLeft + buildingW * 0.34} y1={parapetTopY - 22} x2={buildingLeft + buildingW * 0.34} y2={parapetTopY + 2} />
      {[model.plinthTopInches, ...model.floors.map((f) => f.slabTopInches), model.parapetTopInches].map(
        (lvl, idx) => {
          const ly = yAt(lvl);
          return (
            <g key={`mk-tick-${idx}`}>
              <line x1={buildingLeft - 24} y1={ly} x2={buildingLeft + 4} y2={ly} />
              <line x1={buildingRight - 4} y1={ly} x2={buildingRight + 22} y2={ly} />
            </g>
          );
        }
      )}
      <line x1={buildingLeft - 14} y1={parapetTopY - 14} x2={buildingRight + 14} y2={parapetTopY - 14} strokeOpacity={0.28} />
    </g>
  );
}
