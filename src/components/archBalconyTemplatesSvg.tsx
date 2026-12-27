/**
 * Balcony Templates 2D — one-tap full balcony units, true-depth layered
 * drawing matching Studio 3D: slab + fascia, wood soffit + LEDs, recessed
 * back slider (divisions honoured), rail variant, planter/pergola/curve/
 * jaali/swing extras. Own code, inspired by ArchFacade template idea.
 */
import type { ReactNode } from 'react';
import type { BalconyFrameStyle, BalconyRailingStyle, ElementKind } from '../lib/elements';
import { clampDivisions } from '../lib/elements';
import { DEFAULT_ELEMENT_COLOR, isDarkHex } from '../lib/colors';
import { BossGrammarSvg } from './archBossGrammarSvg';

export const BALCONY_TEMPLATE_KINDS = [
  'tpl-balcony-glass-rail', 'tpl-balcony-ms-rail', 'tpl-balcony-recessed-niche',
  'tpl-balcony-planter', 'tpl-balcony-pergola', 'tpl-balcony-curved',
  'tpl-balcony-double-height', 'tpl-balcony-jaali-privacy',
  'tpl-balcony-frame-box', 'tpl-balcony-terrace-swing',
  'tpl-balcony-navy-groove', 'tpl-balcony-ochre-voronoi', 'tpl-balcony-twin-arch',
  'tpl-balcony-niche-bar', 'tpl-balcony-t-post-glass', 'tpl-balcony-slotted-pier',
] as const;

export function isBalconyTemplateKind(kind: string): boolean {
  return (BALCONY_TEMPLATE_KINDS as readonly string[]).includes(kind);
}

export interface BalconyTemplateSvgProps {
  kind: ElementKind;
  x: number; y: number; width: number; height: number;
  pxPerInch: number;
  color?: string; secondaryColor?: string; accentColor?: string;
  divisions?: number;
  railingStyle?: BalconyRailingStyle;
  frameStyle?: BalconyFrameStyle;
  recessDepthInches?: number;
  isThumbnail?: boolean;
  dynamicParams?: Record<string, number>;
}

export function BalconyTemplateSvg(p: BalconyTemplateSvgProps): ReactNode {
  const { kind, x, y, width: W, height: H, pxPerInch } = p;
  const color = p.color ?? DEFAULT_ELEMENT_COLOR;
  const custom = color.toUpperCase() !== DEFAULT_ELEMENT_COLOR;
  const frameFill = custom ? color : '#F3EFE6';
  const accent = p.accentColor ?? '#B5895E';
  const wood = '#8A5A38', woodDark = '#5E3D26';
  const ink = '#1D1A16', fine = '#857763';
  const sw = p.isThumbnail ? 1.05 : 1.12, swI = p.isThumbnail ? 0.75 : 0.82;
  const divs = clampDivisions(p.divisions ?? 3);
  const rail: BalconyRailingStyle = p.railingStyle ??
    (kind === 'tpl-balcony-ms-rail' || kind === 'tpl-balcony-jaali-privacy' ? 'ms-steel'
      : kind === 'tpl-balcony-terrace-swing' ? 'parapet-wall' : 'glass');
  const recessIn = p.recessDepthInches ?? 48;
  const depthT = Math.max(0, Math.min(1, recessIn / 72)); // recess slider -> reveal depth
  const reveal = Math.min(W * 0.14, Math.max(2, (3 + depthT * 9) * pxPerInch));
  const slabH = Math.max(3, Math.min(H * 0.07, 6 * pxPerInch));
  const topH = kind === 'tpl-balcony-pergola' || kind === 'tpl-balcony-terrace-swing'
    ? Math.max(3, H * 0.05) : slabH;
  const railH = Math.min(H * 0.36, 42 * pxPerInch);
  const railTop = y + H - slabH - railH;
  const backX = x + reveal, backW = Math.max(6, W - reveal * 2);
  const backY = y + topH + reveal * 0.55;
  const dark = isDarkHex(frameFill);

  const foliage = (cx: number, cy: number, r: number, key: string) => (
    <g key={key} pointerEvents="none">
      {[-0.55, 0, 0.55].map((f, i) => (
        <ellipse key={i} cx={cx + f * r * 1.4} cy={cy - (i === 1 ? r * 0.35 : 0)}
          rx={r * 0.72} ry={r * 0.5}
          fill={['#6D8B62', '#87A37A', '#56754D'][i]} stroke="#2B3A27" strokeWidth={0.5} />
      ))}
    </g>
  );

  // back slider with divisions + curtains hint
  const dw = backW * 0.62, dx = x + (W - dw) / 2;
  const dh = Math.max(8, y + H - slabH - backY - 2);
  const slider = (
    <g>
      <rect x={dx} y={backY} width={dw} height={dh} fill="#3D4A55" stroke={ink} strokeWidth={sw} />
      <rect x={dx} y={backY} width={dw} height={dh} fill="#9DB8C4" fillOpacity={0.35} />
      <polygon points={`${dx},${backY + dh} ${dx + dw * 0.42},${backY} ${dx + dw * 0.62},${backY} ${dx + dw * 0.2},${backY + dh}`}
        fill="#FFFFFF" fillOpacity={0.14} pointerEvents="none" />
      {Array.from({ length: divs - 1 }, (_, i) => (
        <line key={i} x1={dx + (dw * (i + 1)) / divs} y1={backY} x2={dx + (dw * (i + 1)) / divs} y2={backY + dh}
          stroke="#262B32" strokeWidth={swI} />
      ))}
      <rect x={dx + dw * 0.66} y={backY + dh * 0.44} width={Math.max(1.6, 1.2 * pxPerInch)} height={dh * 0.16} fill="#262B32" />
    </g>
  );

  const railLayer = (rx: number, rw: number, top: number, rh: number) => {
    const base = top + rh;
    if (kind === 'tpl-balcony-niche-bar') {
      return <BossGrammarSvg kind="niche-bar-parapet" x={rx} y={top} width={rw} height={rh} pxPerInch={pxPerInch} color={frameFill} secondaryColor={p.secondaryColor} accentColor={accent} dynamicParams={p.dynamicParams} isThumbnail={p.isThumbnail} />;
    }
    if (kind === 'tpl-balcony-t-post-glass') {
      return <BossGrammarSvg kind="t-post-glass-rail" x={rx} y={top} width={rw} height={rh} pxPerInch={pxPerInch} color={frameFill} secondaryColor={p.secondaryColor} accentColor={p.accentColor} dynamicParams={p.dynamicParams} isThumbnail={p.isThumbnail} />;
    }
    if (kind === 'tpl-balcony-navy-groove') {
      // triple white divider pillars over glass
      return (
        <g>
          <rect x={rx} y={base - rh * 0.3} width={rw} height={rh * 0.3} fill={frameFill} stroke={ink} strokeWidth={sw} />
          <rect x={rx + 1} y={top + 2} width={rw - 2} height={rh * 0.7 - 2} fill="#A9C6D4" fillOpacity={0.4} stroke={ink} strokeWidth={swI} />
          {[0.25, 0.5, 0.75].map((f, i) => (
            <rect key={i} x={rx + rw * f - Math.max(2, 2.4 * pxPerInch)} y={top} width={Math.max(4, 4.8 * pxPerInch)} height={rh} fill="#F4EFE4" stroke={ink} strokeWidth={swI} />
          ))}
          <rect x={rx} y={top} width={rw} height={Math.max(2, rh * 0.07)} fill="#262B32" />
        </g>
      );
    }
    if (kind === 'tpl-balcony-jaali-privacy') {
      const cells = Math.max(4, Math.round(rw / Math.max(7, 9 * pxPerInch)));
      return (
        <g>
          <rect x={rx} y={base - rh * 0.34} width={rw} height={rh * 0.34} fill={frameFill} stroke={ink} strokeWidth={sw} />
          <rect x={rx} y={top} width={rw} height={rh * 0.66} fill="#B4653F" fillOpacity={0.16} stroke={ink} strokeWidth={swI} />
          {Array.from({ length: cells }, (_, i) => {
            const cx = rx + ((i + 0.5) * rw) / cells, cy = top + rh * 0.33, r = Math.min(rw / cells, rh * 0.66) * 0.42;
            return <polygon key={i} points={`${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`}
              fill="none" stroke="#8A4A2E" strokeWidth={swI} />;
          })}
        </g>
      );
    }
    if (rail === 'parapet-wall') return (
      <g>
        <rect x={rx} y={top} width={rw} height={rh} fill={frameFill} stroke={ink} strokeWidth={sw} />
        <rect x={rx - 1} y={top} width={rw + 2} height={Math.max(2, rh * 0.09)} fill={accent} stroke={ink} strokeWidth={swI} />
      </g>
    );
    const upH = rh * 0.3;
    const upstand = <rect x={rx} y={base - upH} width={rw} height={upH} fill={frameFill} stroke={ink} strokeWidth={sw} />;
    if (rail === 'ms-steel' || rail === 'ss') {
      const bars = Math.max(5, Math.round(rw / Math.max(4, 4.8 * pxPerInch)));
      return (
        <g>{upstand}
          {Array.from({ length: bars }, (_, i) => (
            <line key={i} x1={rx + ((i + 0.5) * rw) / bars} y1={top + 2} x2={rx + ((i + 0.5) * rw) / bars} y2={base - upH}
              stroke={rail === 'ss' ? '#9BA4AC' : '#262B32'} strokeWidth={swI} />
          ))}
          <rect x={rx} y={top} width={rw} height={Math.max(2, rh * 0.07)} fill={rail === 'ss' ? '#B9C2CC' : '#262B32'} />
        </g>
      );
    }
    // glass
    const panels = Math.max(2, Math.round(rw / Math.max(16, 36 * pxPerInch)));
    return (
      <g>{upstand}
        <rect x={rx + 1} y={top + 2} width={rw - 2} height={rh - upH - 2} fill="#A9C6D4" fillOpacity={0.42} stroke={ink} strokeWidth={swI} />
        <polygon points={`${rx + rw * 0.08},${base - upH} ${rx + rw * 0.4},${top + 2} ${rx + rw * 0.54},${top + 2} ${rx + rw * 0.22},${base - upH}`}
          fill="#FFFFFF" fillOpacity={0.22} pointerEvents="none" />
        {Array.from({ length: panels - 1 }, (_, i) => (
          <line key={i} x1={rx + (rw * (i + 1)) / panels} y1={top + 2} x2={rx + (rw * (i + 1)) / panels} y2={base - upH}
            stroke="#E8EEF4" strokeWidth={1} />
        ))}
        <rect x={rx} y={top} width={rw} height={Math.max(2, rh * 0.07)} fill="#262B32" />
      </g>
    );
  };

  const planterRow = (py: number, ph: number) => (
    <g>
      <rect x={x + W * 0.06} y={py} width={W * 0.88} height={ph} fill={accent} stroke={ink} strokeWidth={swI} />
      {Array.from({ length: Math.max(3, Math.round(W / Math.max(14, 18 * pxPerInch))) }, (_v: unknown, i: number) =>
        foliage(x + W * (0.12 + (0.76 * (i + 0.5)) / Math.max(3, Math.round(W / Math.max(14, 18 * pxPerInch)))), py - ph * 0.25, Math.max(3, ph * 0.55), `pl-${i}`))}
    </g>
  );

  const pergolaTop = (
    <g>
      {Array.from({ length: Math.max(4, Math.round(W / Math.max(8, 13 * pxPerInch))) }, (_v: unknown, i: number) => (
        <rect key={i} x={x + (W * i) / Math.max(4, Math.round(W / Math.max(8, 13 * pxPerInch))) + 1} y={y} width={Math.max(2.5, W / Math.max(4, Math.round(W / Math.max(8, 13 * pxPerInch))) - 3)} height={topH + 2}
          fill={i % 2 ? woodDark : wood} stroke={ink} strokeWidth={0.5} />
      ))}
      <rect x={x} y={y + topH} width={W} height={Math.max(2, topH * 0.5)} fill={woodDark} stroke={ink} strokeWidth={swI} />
    </g>
  );

  const frameBox = kind === 'tpl-balcony-frame-box';
  const ft = frameBox ? Math.min(W, H) * 0.09 : 0;
  const curved = kind === 'tpl-balcony-curved';
  const bulge = curved ? Math.min(H * 0.06, 7 * pxPerInch) * (0.4 + depthT) : 0;

  return (
    <g data-element-shape={kind}>
      {/* recess reveals: side returns + soffit (true depth) */}
      <polygon points={`${x},${y} ${x + W},${y} ${backX + backW},${backY} ${backX},${backY}`} fill="#BCC8D8" stroke={fine} strokeWidth={0.6} />
      <polygon points={`${x},${y} ${backX},${backY} ${backX},${y + H - slabH} ${x},${y + H - slabH}`} fill="#CBD6E4" stroke={fine} strokeWidth={0.6} />
      <polygon points={`${x + W},${y} ${backX + backW},${backY} ${backX + backW},${y + H - slabH} ${x + W},${y + H - slabH}`} fill="#CBD6E4" stroke={fine} strokeWidth={0.6} />
      <rect x={backX} y={backY} width={backW} height={Math.max(4, y + H - slabH - backY)} fill="#DDE4EE" />
      {slider}
      {kind === 'tpl-balcony-double-height' && (
        <g>
          <rect x={x + reveal} y={y + H * 0.52} width={backW} height={slabH * 0.8} fill={frameFill} stroke={ink} strokeWidth={swI} />
          {railLayer(x + reveal + 2, backW - 4, y + H * 0.52 - railH * 0.82, railH * 0.82)}
          <line x1={x + W / 2} y1={y + topH} x2={x + W / 2} y2={y + H * 0.2} stroke={ink} strokeWidth={0.7} />
          <circle cx={x + W / 2} cy={y + H * 0.22} r={Math.max(2.5, 3 * pxPerInch)} fill="#FFD98A" stroke={ink} strokeWidth={0.6} />
        </g>
      )}
      {kind === 'tpl-balcony-jaali-privacy' && (
        <g>{Array.from({ length: 6 }, (_, i) => (
          <rect key={i} x={x + W - reveal - 3 - i * Math.max(2.4, 3.4 * pxPerInch)} y={backY}
            width={Math.max(1.6, 2.2 * pxPerInch)} height={Math.max(6, y + H - slabH - backY)}
            fill={i % 2 ? woodDark : wood} stroke={ink} strokeWidth={0.4} />
        ))}</g>
      )}
      {kind === 'tpl-balcony-terrace-swing' && (() => {
        const swd = W * 0.44, sx = x + (W - swd) / 2, seatY = railTop - railH * 0.28;
        return (
          <g>
            <line x1={sx - 4} y1={y + topH + 4} x2={sx + swd + 4} y2={y + topH + 4} stroke={woodDark} strokeWidth={Math.max(2, 2.4 * pxPerInch)} />
            {[sx + 3, sx + swd - 3].map((fx, i) => (
              <line key={i} x1={fx} y1={y + topH + 4} x2={fx} y2={seatY} stroke={ink} strokeWidth={0.7} />
            ))}
            <rect x={sx} y={seatY} width={swd} height={Math.max(3, H * 0.045)} fill={wood} stroke={ink} strokeWidth={swI} />
            <rect x={sx + 2} y={seatY - Math.max(3, H * 0.04)} width={swd - 4} height={Math.max(3, H * 0.04)} fill="#7E8C6A" stroke={ink} strokeWidth={0.5} />
          </g>
        );
      })()}
      {kind === 'tpl-balcony-navy-groove' && (
        <g pointerEvents="none">
          <rect x={backX} y={backY} width={backW} height={Math.max(4, y + H - slabH - backY)} fill={custom ? color : '#16233F'} />
          {[...Array(Math.max(6, Math.round(H / Math.max(5, 6 * pxPerInch)))).keys()].map((i, _j, arr) => (
            <line key={i} x1={backX + 2} x2={backX + backW - 2} y1={backY + ((y + H - slabH - backY) * (i + 0.5)) / arr.length} y2={backY + ((y + H - slabH - backY) * (i + 0.5)) / arr.length} stroke="#F4EFE4" strokeOpacity={0.85} strokeWidth={1.1} />
          ))}
          {slider}
        </g>
      )}
      {kind === 'tpl-balcony-ochre-voronoi' && (
        <g>
          <rect x={backX} y={backY} width={backW * 0.34} height={Math.max(4, y + H - slabH - backY)} fill={custom ? color : '#C9973F'} stroke={ink} strokeWidth={swI} />
          <BossGrammarSvg kind="voronoi-cnc-jali" x={x + W - reveal - W * 0.3} y={backY} width={W * 0.3} height={Math.max(6, y + H - slabH - backY)} pxPerInch={pxPerInch} color={p.secondaryColor ?? '#F4EFE4'} accentColor={accent} dynamicParams={{ density: 3 }} isThumbnail={p.isThumbnail} />
        </g>
      )}
      {kind === 'tpl-balcony-slotted-pier' && (
        <BossGrammarSvg kind="slotted-ladder-pier" x={x + W - Math.max(10, W * 0.14)} y={y + topH} width={Math.max(10, W * 0.14)} height={Math.max(8, H - topH - slabH)} pxPerInch={pxPerInch} color={frameFill} secondaryColor={p.secondaryColor} accentColor={accent} dynamicParams={p.dynamicParams} isThumbnail={p.isThumbnail} />
      )}
      {/* front rail (curved bows toward viewer: arc top edge) */}
      {curved ? (
        <g>
          <path d={`M ${x + 2} ${railTop + bulge} Q ${x + W / 2} ${railTop - bulge} ${x + W - 2} ${railTop + bulge} L ${x + W - 2} ${y + H - slabH} L ${x + 2} ${y + H - slabH} Z`}
            fill="#A9C6D4" fillOpacity={0.4} stroke={ink} strokeWidth={swI} />
          <path d={`M ${x + 2} ${railTop + bulge} Q ${x + W / 2} ${railTop - bulge} ${x + W - 2} ${railTop + bulge}`}
            fill="none" stroke="#262B32" strokeWidth={Math.max(2, 2.2 * pxPerInch)} />
          <rect x={x + 2} y={y + H - slabH - railH * 0.3} width={W - 4} height={railH * 0.3} fill={frameFill} stroke={ink} strokeWidth={sw} />
        </g>
      ) : railLayer(x + 2, W - 4, railTop, railH)}
      {(kind === 'tpl-balcony-planter' || kind === 'tpl-balcony-pergola') &&
        planterRow(railTop + railH * 0.52, Math.max(4, railH * 0.3))}
      {/* top slab / pergola + wood soffit + LEDs */}
      {kind === 'tpl-balcony-pergola' || kind === 'tpl-balcony-terrace-swing' ? pergolaTop : (
        <g>
          <rect x={x} y={y} width={W} height={topH} fill={frameFill} stroke={ink} strokeWidth={sw} />
          <rect x={x + 2} y={y + topH} width={W - 4} height={Math.max(2, topH * 0.45)} fill={wood} stroke={fine} strokeWidth={0.5} />
          {[0.3, 0.5, 0.7].map((f, i) => (
            <circle key={i} cx={x + W * f} cy={y + topH + Math.max(1.5, topH * 0.22)} r={Math.max(1.4, 1.6 * pxPerInch)} fill="#FFD98A" />
          ))}
        </g>
      )}
      {kind === 'tpl-balcony-twin-arch' && (
        <BossGrammarSvg kind="scalloped-twin-arch-fascia" x={x + 2} y={y + topH} width={W - 4} height={Math.min(H * 0.24, 30 * pxPerInch + 8)} pxPerInch={pxPerInch} color={frameFill} secondaryColor={p.secondaryColor} accentColor={p.accentColor} dynamicParams={p.dynamicParams} isThumbnail={p.isThumbnail} />
      )}
      {/* floor slab + fascia */}
      <rect x={x} y={y + H - slabH} width={W} height={slabH} fill={frameFill} stroke={ink} strokeWidth={sw} />
      <rect x={x} y={y + H - slabH} width={W} height={Math.max(2, slabH * 0.4)} fill={accent} />
      {frameBox && (
        <path d={`M ${x} ${y + H} V ${y} H ${x + W} V ${y + H} H ${x + W - ft} V ${y + ft} H ${x + ft} V ${y + H} Z`}
          fill={frameFill} fillRule="evenodd" stroke={ink} strokeWidth={sw} fillOpacity={dark ? 0.92 : 0.96} />
      )}
      <rect x={x} y={y} width={W} height={H} fill="none" stroke={ink} strokeWidth={sw} />
    </g>
  );
}
