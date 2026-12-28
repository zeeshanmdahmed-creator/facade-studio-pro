/**
 * Premium Window (v17.76) — first premium element rebuild.
 * Layered true-depth 2D: stepped stone architrave, shadow gap, deep
 * splayed reveal, bronze profile frame with bevels + glazing bead,
 * interior depth behind sky-reflecting glass, sheer/drape folds,
 * projecting sill with drip groove, contact + cast shadow.
 * Colours: main = surround, secondary = glass tint, accent = sill/hardware.
 * Dynamic: divisions, recess depth, openness, visibility state, border
 * style and every Window style (standard/sliding/french/arch/circular/
 * safety-grill/tall-stair) all drive this renderer.
 */
import { useId } from 'react';
import type { FacadeElement } from '../lib/elements';
import { getDynamicState } from '../lib/dynamicProps';

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
  return [parseInt(v.slice(0, 2), 16) || 0, parseInt(v.slice(2, 4), 16) || 0, parseInt(v.slice(4, 6), 16) || 0];
}
function toHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}
export function mixHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = rgb(a); const [r2, g2, b2] = rgb(b);
  return toHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}
export function shade(hex: string, f: number): string {
  const [r, g, b] = rgb(hex);
  return f >= 1 ? mixHex(hex, '#FFFFFF', Math.min(0.85, f - 1)) : toHex(r * f, g * f, b * f);
}

export interface PremiumWindowProps {
  el: Pick<FacadeElement, 'kind' | 'style' | 'borderStyle' | 'divisions' | 'curtainStyle' | 'recessDepthInches' | 'dynamicParams' | 'dynamicState' | 'secondaryColor' | 'accentColor'>;
  x: number; y: number; width: number; height: number;
  pxPerInch: number; color: string; isThumbnail?: boolean;
}

export function PremiumWindowSvg({ el, x, y, width: w, height: h, pxPerInch: p, color, isThumbnail }: PremiumWindowProps) {
  const rawId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const uid = `pw${rawId}`;
  const style = el.style ?? 'standard';
  const border = el.borderStyle ?? 'minimal';
  const divisions = Math.max(1, Math.min(6, el.divisions ?? (style === 'sliding-3' ? 3 : 2)));
  const recessIn = el.recessDepthInches ?? 12;
  const openness = Math.max(0, Math.min(100, el.dynamicParams?.openness ?? 0)) / 100;
  const state = getDynamicState(el as FacadeElement);
  const openAmt = state === 'Open' ? Math.max(openness, 0.55) : openness;
  const curtains = state === 'Curtains' || el.curtainStyle === 'sheer' || el.curtainStyle === 'drapes';
  const minimal = state === 'Minimal';

  const surround = border === 'contrasting' ? '#2E2A26' : color;
  const surLight = shade(surround, 1.10);
  const surMid = shade(surround, 0.94);
  const surDark = shade(surround, 0.72);
  const frame = mixHex(color, '#241D18', 0.78);
  const frameLight = shade(frame, 1.45);
  const frameDark = shade(frame, 0.62);
  const glassTint = el.secondaryColor ?? '#7FA3B5';
  const accent = el.accentColor ?? '#B5895E';
  const sillCol = mixHex(surround, accent, 0.28);

  const aIn = border === 'thick' || border === 'projecting' ? 5 : 3.2;
  const a = Math.max(isThumbnail ? 2.4 : 3.5, Math.min(aIn * p, w * 0.09, h * 0.09));
  const reveal = Math.max(1.6, Math.min(recessIn * 0.5 * Math.max(p, 0.55), w * 0.055, h * 0.055));
  const f = Math.max(1.8, Math.min(2.3 * p, w * 0.045, h * 0.045)); // frame profile
  const gx = x + reveal + f, gy = y + reveal + f;
  const gw = Math.max(4, w - (reveal + f) * 2), gh = Math.max(4, h - (reveal + f) * 2);
  const isArch = style === 'arch';
  const isCirc = style === 'circular';
  const archR = w / 2;
  const shapePath = isCirc
    ? ''
    : isArch
      ? `M ${x} ${y + h} L ${x} ${y + archR} A ${archR} ${archR} 0 0 1 ${x + w} ${y + archR} L ${x + w} ${y + h} Z`
      : `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`;
  const sashW = gw / divisions;
  const transom = style === 'tall-stair' ? 0.3 : 0;

  const drape = (side: 0 | 1) => {
    const dw = gw * (curtains ? 0.17 : 0.10);
    const dx = side === 0 ? gx : gx + gw - dw;
    const folds = 5;
    const pts: string[] = [];
    for (let i = 0; i <= folds; i++) {
      const fx = dx + (dw * i) / folds;
      const sway = Math.sin(i * 1.7 + side) * dw * 0.05;
      pts.push(`${i === 0 ? 'M' : 'L'} ${fx + sway} ${gy + gh}`);
    }
    return (
      <g key={`drape-${side}`}>
        <path d={`M ${dx} ${gy} H ${dx + dw} L ${dx + dw * (side ? 0.86 : 1.14)} ${gy + gh} H ${dx + dw * (side ? -0.14 : 0.14)} Z`}
          fill={`url(#${uid}-drape)`} opacity={curtains ? 0.96 : 0.82} />
        {Array.from({ length: folds }).map((_, i) => {
          const fx = dx + (dw * (i + 0.5)) / folds;
          return <path key={i} d={`M ${fx} ${gy + 1} C ${fx - dw * 0.05} ${gy + gh * 0.4}, ${fx + dw * 0.05} ${gy + gh * 0.7}, ${fx} ${gy + gh - 1}`}
            fill="none" stroke="#8A6F52" strokeOpacity={0.38} strokeWidth={Math.max(0.5, p * 0.35)} />;
        })}
        <path d={pts.join(' ')} fill="none" stroke="#6E563E" strokeOpacity={0.3} strokeWidth={0.7} />
      </g>
    );
  };

  return (
    <g data-premium-window="true" data-premium-style={style}>
      <defs>
        <linearGradient id={`${uid}-surround`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor={surLight} /><stop offset="0.55" stopColor={surround} /><stop offset="1" stopColor={surMid} />
        </linearGradient>
        <linearGradient id={`${uid}-reveal-l`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={surDark} /><stop offset="1" stopColor="#171310" />
        </linearGradient>
        <linearGradient id={`${uid}-reveal-r`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#241D18" /><stop offset="1" stopColor={shade(surround, 0.82)} />
        </linearGradient>
        <linearGradient id={`${uid}-glass`} x1="0" y1="0" x2="0.25" y2="1">
          <stop offset="0" stopColor={shade(glassTint, 1.35)} />
          <stop offset="0.34" stopColor={mixHex(glassTint, '#4A3A2C', 0.45)} />
          <stop offset="0.72" stopColor="#3B2E23" />
          <stop offset="1" stopColor="#57432F" />
        </linearGradient>
        <linearGradient id={`${uid}-arch-glass-sheen`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.5" />
          <stop offset="0.45" stopColor="#FFFFFF" stopOpacity="0.06" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${uid}-drape`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#E9DCC4" /><stop offset="0.5" stopColor="#C9A87E" /><stop offset="1" stopColor="#8A6B48" />
        </linearGradient>
        <linearGradient id={`${uid}-sill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={shade(sillCol, 1.12)} /><stop offset="0.35" stopColor={sillCol} /><stop offset="1" stopColor={shade(sillCol, 0.68)} />
        </linearGradient>
        <filter id={`${uid}-blur`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation={Math.max(1.2, p * 1.1)} />
        </filter>
        <clipPath id={`${uid}-clip`}>
          {isCirc
            ? <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} />
            : <path d={shapePath} />}
        </clipPath>
        <clipPath id={`${uid}-glassclip`}><rect x={gx} y={gy} width={gw} height={gh} /></clipPath>
      </defs>

      {/* cast + contact shadow (Depth switch hides via data attr) */}
      {!isThumbnail && (
        <g data-soft-cast-shadow="true" pointerEvents="none">
          <rect x={x - a + p * 1.6} y={y - a + p * 2.2} width={w + a * 2} height={h + a * 2.4}
            fill="#2A2118" opacity={border === 'projecting' ? 0.30 : 0.22} filter={`url(#${uid}-blur)`} />
        </g>
      )}

      {/* stepped architrave surround */}
      {isCirc ? (
        <>
          <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2 + a} ry={h / 2 + a} fill={`url(#${uid}-surround)`} stroke={surDark} strokeWidth={0.9} />
          <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2 + a * 0.45} ry={h / 2 + a * 0.45} fill="none" stroke={surLight} strokeWidth={Math.max(0.8, a * 0.28)} />
          <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} fill="none" stroke="#171310" strokeWidth={Math.max(1, a * 0.3)} />
        </>
      ) : (
        <>
          <path d={isArch
            ? `M ${x - a} ${y + h + a} L ${x - a} ${y + archR} A ${archR + a} ${archR + a} 0 0 1 ${x + w + a} ${y + archR} L ${x + w + a} ${y + h + a} Z`
            : `M ${x - a} ${y - a} H ${x + w + a} V ${y + h + a} H ${x - a} Z`}
            fill={`url(#${uid}-surround)`} stroke={surDark} strokeWidth={0.9} />
          <path d={isArch
            ? `M ${x - a * 0.45} ${y + h + a * 0.45} L ${x - a * 0.45} ${y + archR} A ${archR + a * 0.45} ${archR + a * 0.45} 0 0 1 ${x + w + a * 0.45} ${y + archR} L ${x + w + a * 0.45} ${y + h + a * 0.45}`
            : `M ${x - a * 0.45} ${y + h + a * 0.45} V ${y - a * 0.45} H ${x + w + a * 0.45} V ${y + h + a * 0.45}`}
            fill="none" stroke={surLight} strokeWidth={Math.max(0.8, a * 0.26)} />
          {/* stone joints on architrave */}
          {!minimal && !isArch && [0.25, 0.5, 0.75].map((t) => (
            <g key={t} stroke={surDark} strokeOpacity={0.35} strokeWidth={0.6}>
              <line x1={x - a} y1={y + h * t} x2={x} y2={y + h * t} />
              <line x1={x + w} y1={y + h * t} x2={x + w + a} y2={y + h * t} />
            </g>
          ))}
          {/* shadow gap */}
          <path d={shapePath} fill="none" stroke="#171310" strokeWidth={Math.max(1, a * 0.32)} />
        </>
      )}

      <g clipPath={`url(#${uid}-clip)`}>
        {/* deep splayed reveal */}
        <rect x={x} y={y} width={w} height={h} fill="#241D18" />
        <polygon points={`${x},${y} ${x + reveal},${y + reveal} ${x + reveal},${y + h - reveal} ${x},${y + h}`} fill={`url(#${uid}-reveal-l)`} />
        <polygon points={`${x + w},${y} ${x + w - reveal},${y + reveal} ${x + w - reveal},${y + h - reveal} ${x + w},${y + h}`} fill={`url(#${uid}-reveal-r)`} />
        <polygon points={`${x},${y} ${x + w},${y} ${x + w - reveal},${y + reveal} ${x + reveal},${y + reveal}`} fill="#120E0B" />
        <polygon points={`${x},${y + h} ${x + w},${y + h} ${x + w - reveal},${y + h - reveal} ${x + reveal},${y + h - reveal}`} fill={shade(surround, 0.8)} />
        {/* header shadow wash inside reveal */}
        <rect x={x + reveal} y={y + reveal} width={w - reveal * 2} height={Math.max(2, h * 0.07)} fill="#000000" opacity={0.35} />

        {/* outer frame profile */}
        <rect x={x + reveal} y={y + reveal} width={w - reveal * 2} height={h - reveal * 2} fill={frame} />
        <rect x={x + reveal} y={y + reveal} width={w - reveal * 2} height={Math.max(1, f * 0.32)} fill={frameLight} opacity={0.85} />
        <rect x={x + reveal} y={y + reveal} width={Math.max(1, f * 0.3)} height={h - reveal * 2} fill={frameLight} opacity={0.55} />
        <rect x={x + w - reveal - Math.max(1, f * 0.3)} y={y + reveal} width={Math.max(1, f * 0.3)} height={h - reveal * 2} fill={frameDark} />

        {/* interior + glass */}
        <g clipPath={`url(#${uid}-glassclip)`}>
          <rect x={gx} y={gy} width={gw} height={gh} fill={`url(#${uid}-glass)`} />
          {/* room depth: back wall panels + warm glow + floor reflection */}
          {!minimal && (
            <>
              <rect x={gx + gw * 0.16} y={gy + gh * 0.14} width={gw * 0.68} height={gh * 0.58} fill="none" stroke="#E8D9BE" strokeOpacity={0.20} strokeWidth={Math.max(0.7, p * 0.4)} />
              <ellipse cx={gx + gw * 0.5} cy={gy + gh * 0.30} rx={gw * 0.20} ry={gh * 0.13} fill="#FFD98A" opacity={0.13} filter={`url(#${uid}-blur)`} />
              <circle cx={gx + gw * 0.5} cy={gy + gh * 0.24} r={Math.max(1.2, p * 0.8)} fill="#FFE9B8" opacity={0.9} />
              <line x1={gx + gw * 0.5} y1={gy} x2={gx + gw * 0.5} y2={gy + gh * 0.24} stroke="#1A140F" strokeWidth={Math.max(0.6, p * 0.3)} />
              <rect x={gx} y={gy + gh * 0.78} width={gw} height={gh * 0.22} fill="#8A6B48" opacity={0.34} />
              <polygon points={`${gx},${gy + gh} ${gx + gw * 0.3},${gy + gh * 0.78} ${gx + gw * 0.7},${gy + gh * 0.78} ${gx + gw},${gy + gh}`} fill="#E9DCC4" opacity={0.14} />
            </>
          )}
          {drape(0)}{drape(1)}
          {/* sheer centre folds */}
          {curtains && Array.from({ length: 9 }).map((_, i) => (
            <path key={i} d={`M ${gx + gw * (0.2 + i * 0.075)} ${gy} C ${gx + gw * (0.19 + i * 0.075)} ${gy + gh * 0.5}, ${gx + gw * (0.21 + i * 0.075)} ${gy + gh * 0.8}, ${gx + gw * (0.2 + i * 0.075)} ${gy + gh}`}
              fill="none" stroke="#F3E9D2" strokeOpacity={0.30} strokeWidth={Math.max(0.6, p * 0.45)} />
          ))}
          {/* open sash: see-through dark opening, sash slid/swung aside */}
          {openAmt > 0.02 && (
            <rect x={gx + sashW * (divisions - 1)} y={gy} width={sashW * openAmt} height={gh} fill="#0E0B08" opacity={0.88} />
          )}
          {/* sky reflection sheen */}
          <polygon points={`${gx},${gy + gh * 0.55} ${gx + gw * 0.42},${gy} ${gx + gw * 0.68},${gy} ${gx + gw * 0.18},${gy + gh} ${gx},${gy + gh}`}
            fill={`url(#${uid}-arch-glass-sheen)`} />
          <polygon points={`${gx + gw * 0.55},${gy + gh} ${gx + gw * 0.86},${gy} ${gx + gw * 0.95},${gy} ${gx + gw * 0.68},${gy + gh}`}
            fill="#FFFFFF" opacity={0.10} />
        </g>

        {/* sashes: stiles, rails, glazing bead, handles */}
        {Array.from({ length: divisions }).map((_, i) => {
          const sx = gx + i * sashW - (openAmt > 0.02 && i === divisions - 1 && (style.startsWith('sliding')) ? sashW * openAmt * 0.85 : 0);
          const sw2 = Math.max(1.4, Math.min(1.7 * p, sashW * 0.09));
          return (
            <g key={i}>
              <rect x={sx} y={gy} width={sw2} height={gh} fill={frame} />
              <rect x={sx + sashW - sw2} y={gy} width={sw2} height={gh} fill={frame} />
              <rect x={sx} y={gy} width={sashW} height={sw2} fill={frame} />
              <rect x={sx} y={gy + gh - sw2 * 1.35} width={sashW} height={sw2 * 1.35} fill={frame} />
              <rect x={sx} y={gy} width={Math.max(0.7, sw2 * 0.3)} height={gh} fill={frameLight} opacity={0.7} />
              {/* glazing bead */}
              <rect x={sx + sw2} y={gy + sw2} width={Math.max(1, sashW - sw2 * 2)} height={Math.max(1, gh - sw2 * 2.35)}
                fill="none" stroke={frameDark} strokeWidth={Math.max(0.6, p * 0.35)} />
              {/* french muntins */}
              {style === 'french-casement' && [0.25, 0.5, 0.75].map((t) => (
                <rect key={t} x={sx + sw2} y={gy + gh * t} width={sashW - sw2 * 2} height={Math.max(1, sw2 * 0.55)} fill={frame} />
              ))}
              {/* handle */}
              {!minimal && sashW > 14 && (
                <g>
                  <rect x={sx + sashW - sw2 - Math.max(1.6, p * 0.9)} y={gy + gh * 0.44} width={Math.max(1.4, p * 0.8)} height={Math.max(5, gh * 0.13)} rx={Math.max(0.7, p * 0.4)} fill={accent} stroke={shade(accent, 0.6)} strokeWidth={0.5} />
                  <rect x={sx + sashW - sw2 - Math.max(1.6, p * 0.9)} y={gy + gh * 0.44} width={Math.max(0.6, p * 0.3)} height={Math.max(5, gh * 0.13)} fill={shade(accent, 1.3)} />
                </g>
              )}
            </g>
          );
        })}
        {/* transom rail */}
        {transom > 0 && (
          <g>
            <rect x={gx} y={gy + gh * transom} width={gw} height={Math.max(1.6, f * 0.8)} fill={frame} />
            <rect x={gx} y={gy + gh * transom} width={gw} height={Math.max(0.7, f * 0.25)} fill={frameLight} opacity={0.8} />
          </g>
        )}
        {/* safety grill in front, with cast offset */}
        {style === 'safety-grill' && (
          <g stroke="#2B2620" strokeWidth={Math.max(1, p * 0.55)}>
            {Array.from({ length: Math.max(3, Math.floor(gw / Math.max(6, p * 4))) }).map((_, i, arr) => {
              const bx = gx + (gw * (i + 0.5)) / arr.length;
              return <line key={i} x1={bx} y1={gy} x2={bx} y2={gy + gh} />;
            })}
            {[0.06, 0.5, 0.94].map((t) => <line key={t} x1={gx} y1={gy + gh * t} x2={gx + gw} y2={gy + gh * t} />)}
          </g>
        )}
        {/* inner shadow at glass edges */}
        <rect x={gx} y={gy} width={gw} height={Math.max(2, gh * 0.05)} fill="#000" opacity={0.28} />
        <rect x={gx} y={gy} width={Math.max(2, gw * 0.03)} height={gh} fill="#000" opacity={0.20} />
      </g>

      {/* projecting sill with drip groove + shadow */}
      {!isCirc && (
        <g>
          <rect x={x - a - p * 0.8} y={y + h + a * 0.55 + Math.max(2.2, p * 1.5)} width={w + a * 2 + p * 1.6} height={Math.max(2, p * 1.1)}
            fill="#2A2118" opacity={0.28} filter={`url(#${uid}-blur)`} data-soft-cast-shadow="true" />
          <polygon points={`${x - a - p * 0.8},${y + h + a * 0.45} ${x + w + a + p * 0.8},${y + h + a * 0.45} ${x + w + a * 0.7},${y + h + a * 0.45 + Math.max(2.4, p * 1.7)} ${x - a * 0.7},${y + h + a * 0.45 + Math.max(2.4, p * 1.7)}`}
            fill={`url(#${uid}-sill)`} stroke={shade(sillCol, 0.6)} strokeWidth={0.7} />
          <line x1={x - a - p * 0.8} y1={y + h + a * 0.45} x2={x + w + a + p * 0.8} y2={y + h + a * 0.45}
            stroke={shade(sillCol, 1.25)} strokeWidth={Math.max(0.8, p * 0.45)} />
          <line x1={x - a * 0.55} y1={y + h + a * 0.45 + Math.max(1.8, p * 1.25)} x2={x + w + a * 0.55} y2={y + h + a * 0.45 + Math.max(1.8, p * 1.25)}
            stroke={shade(accent, 0.75)} strokeWidth={Math.max(0.7, p * 0.4)} />
        </g>
      )}
    </g>
  );
}
