/**
 * Premium Window — Signature rebuild (Zeeshan: "Premium On doesn't look
 * premium; toggle on must be amazing, visible at hero distance AND
 * close-up"). Bold portal language matching the all-element premium:
 * broad capped stone portal surround outside the bbox, dark shadow-gap,
 * bronze inlay, stepped cornice head (keystone on arch/circular) with a
 * warm LED cove glow under the head, projecting sill + bronze drip +
 * stepped corbel brackets, deep splayed reveal, rich sky/interior glass
 * (layered translucent sheen only — glass area stays glass), beaded
 * mullions and bronze hardware. All 8 window styles drive this renderer.
 * Colours: main = portal surround, secondary = glass tint,
 * accent = bronze inlay / sill drip / hardware.
 * Depth Off = same language compressed flat: narrower portal, shallow
 * reveal, no cast shadow, no LED wash.
 */
import { useId } from 'react';
import type { FacadeElement } from '../lib/elements';
import { getDynamicState } from '../lib/dynamicProps';
import { elementDepthOn, readStoredDepth2D } from '../lib/depth2d';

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
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface PremiumWindowProps {
  el: Pick<FacadeElement, 'kind' | 'style' | 'borderStyle' | 'divisions' | 'curtainStyle' | 'recessDepthInches' | 'dynamicParams' | 'dynamicState' | 'secondaryColor' | 'accentColor'>;
  x: number; y: number; width: number; height: number;
  pxPerInch: number; color: string; isThumbnail?: boolean;
}

export function PremiumWindowSvg({ el, x, y, width: w, height: h, pxPerInch: p, color, isThumbnail }: PremiumWindowProps) {
  const uid = `pw${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const style = el.style ?? 'standard';
  const border = el.borderStyle ?? 'minimal';
  const divisions = Math.max(1, Math.min(6, el.divisions ?? (style === 'sliding-3' ? 3 : 2)));
  const recessIn = el.recessDepthInches ?? 12;
  const openness = Math.max(0, Math.min(100, el.dynamicParams?.openness ?? 0)) / 100;
  const state = getDynamicState(el as FacadeElement);
  const openAmt = state === 'Open' ? Math.max(openness, 0.55) : openness;
  const curtains = state === 'Curtains' || el.curtainStyle === 'sheer' || el.curtainStyle === 'drapes';
  const minimal = state === 'Minimal';
  const depthOn = isThumbnail
    || elementDepthOn(readStoredDepth2D(), (el as { depthOverride?: 'inherit' | 'on' | 'off' }).depthOverride);
  const flat = depthOn ? 1 : 0.52; // Depth Off compression factor

  // Palette — stone portal reads light against the wall (dark if contrasting).
  const surround = border === 'contrasting' ? '#2E2A26' : color;
  const stone = border === 'contrasting' ? mixHex(surround, '#6B5D4F', 0.35) : mixHex(surround, '#F7F0DE', 0.52);
  const stoneLight = shade(stone, 1.13);
  const stoneDark = shade(stone, 0.66);
  const frame = mixHex(color, '#211913', 0.82);
  const frameLight = shade(frame, 1.55);
  const frameDark = shade(frame, 0.55);
  const glassTint = el.secondaryColor ?? '#7FA3B5';
  const accent = el.accentColor ?? '#B5895E';
  const accentLight = shade(accent, 1.35);
  const sillCol = mixHex(stone, accent, 0.30);

  const minDim = Math.min(w, h);
  const aIn = border === 'thick' || border === 'projecting' ? 7.6 : border === 'contrasting' ? 6.6 : 5.9;
  const a = clamp(aIn * p, minDim * (isThumbnail ? 0.085 : 0.105), Math.min(minDim * 0.16, 16)) * flat;
  const reveal = clamp(recessIn * 0.55 * Math.max(p, 0.55), minDim * 0.035, minDim * 0.082) * (depthOn ? 1 : 0.35);
  const f = clamp(2.7 * p, minDim * 0.03, minDim * 0.06); // frame profile
  const gx = x + reveal + f, gy = y + reveal + f;
  const gw = Math.max(4, w - (reveal + f) * 2), gh = Math.max(4, h - (reveal + f) * 2);
  const isArch = style === 'arch';
  const isCirc = style === 'circular';
  const isSliding = style === 'sliding-2' || style === 'sliding-3';
  const archR = w / 2;
  const cx = x + w / 2, cy = y + h / 2;
  // Outline of the opening, and of the portal at a given outward offset.
  const outline = (o: number) => isArch
    ? `M ${x - o} ${y + h + o} L ${x - o} ${y + archR} A ${archR + o} ${archR + o} 0 0 1 ${x + w + o} ${y + archR} L ${x + w + o} ${y + h + o} Z`
    : `M ${x - o} ${y - o} H ${x + w + o} V ${y + h + o} H ${x - o} Z`;
  const ringPath = (o: number) => // open ring line (arch/circular inlay & step)
    isCirc
      ? `M ${cx - w / 2 - o} ${cy} A ${w / 2 + o} ${h / 2 + o} 0 1 0 ${cx + w / 2 + o} ${cy} A ${w / 2 + o} ${h / 2 + o} 0 1 0 ${cx - w / 2 - o} ${cy}`
      : `M ${x - o} ${y + h + o} L ${x - o} ${y + archR} A ${archR + o} ${archR + o} 0 0 1 ${x + w + o} ${y + archR} L ${x + w + o} ${y + h + o}`;
  const sashW = gw / divisions;
  const sw2 = clamp(1.9 * p, sashW * 0.045, sashW * 0.11); // sash stile width

  // Drapes: two rich folds masses + one batched fold-stroke path.
  const drapeW = gw * (curtains ? 0.21 : 0.13);
  const drapeFill = (side: 0 | 1) => {
    const dx = side === 0 ? gx : gx + gw - drapeW;
    const lean = drapeW * (side ? -0.16 : 0.16);
    return `M ${dx} ${gy} H ${dx + drapeW} L ${dx + drapeW + lean} ${gy + gh} H ${dx + lean} Z`;
  };
  const foldPath = [0, 1].map((side) => {
    const dx = side === 0 ? gx : gx + gw - drapeW;
    return Array.from({ length: 5 }, (_, i) => {
      const fx = dx + (drapeW * (i + 0.5)) / 5;
      return `M ${fx} ${gy + 1} C ${fx - drapeW * 0.07} ${gy + gh * 0.4} ${fx + drapeW * 0.07} ${gy + gh * 0.72} ${fx} ${gy + gh - 1}`;
    }).join(' ');
  }).join(' ');
  const sheerPath = curtains
    ? Array.from({ length: 9 }, (_, i) => {
        const fx = gx + gw * (0.22 + i * 0.07);
        return `M ${fx} ${gy} C ${fx - gw * 0.012} ${gy + gh * 0.5} ${fx + gw * 0.012} ${gy + gh * 0.8} ${fx} ${gy + gh}`;
      }).join(' ')
    : '';

  // Hardware positions per style (batched into two paths: body + highlight).
  const handleH = Math.max(6, gh * (style === 'french-casement' ? 0.17 : 0.14));
  const handleW = Math.max(1.8, p * 1.05);
  const handleXs: number[] = [];
  if (!minimal && !isThumbnail && sashW > 12) {
    if (style === 'french-casement' && divisions >= 2) {
      handleXs.push(gx + sashW - sw2 - handleW - 1, gx + sashW + sw2 + 1);
    } else if (isSliding) {
      for (let i = 1; i < divisions; i++) handleXs.push(gx + sashW * i - handleW / 2);
    } else if (divisions <= 2) {
      for (let i = 0; i < divisions; i++) handleXs.push(gx + sashW * (i + 1) - sw2 - handleW - 1);
    } else {
      handleXs.push(gx + gw / 2 - handleW / 2);
    }
  }
  const handleY = gy + gh * 0.43;
  const handlePath = handleXs.map((hx) => `M ${hx} ${handleY} h ${handleW} v ${handleH} h ${-handleW} Z`).join(' ');
  const handleHi = handleXs.map((hx) => `M ${hx} ${handleY} h ${handleW * 0.38} v ${handleH} h ${-handleW * 0.38} Z`).join(' ');

  // Cornice (rect styles) / keystone (arch & circular).
  const cornicePath = `M ${x - a * 0.95} ${y - a * 2.05} H ${x + w + a * 0.95} V ${y - a * 1.47} H ${x + w + a * 1.32} V ${y - a * 0.85} H ${x - a * 1.32} V ${y - a * 1.47} H ${x - a * 0.95} Z`;
  const keystonePath = `M ${cx - a * 0.62} ${y - a * 1.85} H ${cx + a * 0.62} L ${cx + a * 0.42} ${y + a * 0.25} H ${cx - a * 0.42} Z`;
  const bronzePath = (isCirc || isArch
    ? ringPath(a * 0.60)
    : `${outline(a * 0.60)} M ${x - a * 1.32} ${y - a * 0.85} H ${x + w + a * 1.32}`)
    + (isArch || isCirc ? ` M ${cx} ${y - a * 1.85} V ${y + a * 0.25}` : '');

  // Sill + corbels (circular gets a chord sill under the ring).
  const sillY = isCirc ? y + h + a * 0.30 : y + h + a * 0.52;
  const sillHalf = isCirc ? w * 0.38 : w / 2 + a * 1.35;
  const sillT = Math.max(2.6, a * 0.62);
  const corbelH = a * 1.3 * (depthOn ? 1 : 0.5);
  const corbelPath = [0.2, 0.8].map((t) => {
    const bx = cx + (t - 0.5) * sillHalf * 2 * 0.82, bw = a * 1.55, by = sillY + sillT;
    return `M ${bx - bw / 2} ${by} H ${bx + bw / 2} L ${bx + bw * 0.34} ${by + corbelH * 0.45} H ${bx + bw * 0.20} L ${bx + bw * 0.13} ${by + corbelH} H ${bx - bw * 0.13} L ${bx - bw * 0.20} ${by + corbelH * 0.45} H ${bx - bw * 0.34} Z`;
  }).join(' ');

  const grillBars = Math.max(3, Math.floor(gw / Math.max(6, p * 4)));
  const grillPath = style === 'safety-grill'
    ? Array.from({ length: grillBars }, (_, i) => `M ${gx + (gw * (i + 0.5)) / grillBars} ${gy} V ${gy + gh}`).join(' ')
      + [0.06, 0.5, 0.94].map((t) => ` M ${gx} ${gy + gh * t} H ${gx + gw}`).join('')
    : '';
  const transoms = style === 'tall-stair' ? [0.30, 0.62] : isArch ? [(archR - reveal - f) / gh] : isCirc ? [0.5] : [];

  return (
    <g data-premium-window="true" data-premium-style={style} data-premium-depth={depthOn ? 'on' : 'off'}>
      <defs>
        <linearGradient id={`${uid}-stone`} x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor={stoneLight} /><stop offset="0.5" stopColor={stone} /><stop offset="1" stopColor={shade(stone, 0.86)} />
        </linearGradient>
        <linearGradient id={`${uid}-reveal-l`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={shade(stone, 0.92)} /><stop offset="1" stopColor="#171310" />
        </linearGradient>
        <linearGradient id={`${uid}-reveal-r`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#100C09" /><stop offset="1" stopColor={shade(stone, 0.62)} />
        </linearGradient>
        <linearGradient id={`${uid}-glass`} x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0" stopColor={mixHex(glassTint, '#FFFFFF', 0.62)} />
          <stop offset="0.30" stopColor={shade(glassTint, 1.12)} />
          <stop offset="0.58" stopColor={mixHex(glassTint, '#3A2C1E', 0.42)} />
          <stop offset="1" stopColor={mixHex(glassTint, '#4A3826', 0.72)} />
        </linearGradient>
        <linearGradient id={`${uid}-sheen`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.85" />
          <stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.18" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${uid}-drape`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#F0E2C6" /><stop offset="0.45" stopColor="#C8A678" /><stop offset="1" stopColor="#7A5A38" />
        </linearGradient>
        <linearGradient id={`${uid}-sill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={shade(sillCol, 1.16)} /><stop offset="0.4" stopColor={sillCol} /><stop offset="1" stopColor={shade(sillCol, 0.62)} />
        </linearGradient>
        <filter id={`${uid}-blur`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation={Math.max(1.4, p * 1.3)} />
        </filter>
        <clipPath id={`${uid}-clip`}>
          {isCirc ? <ellipse cx={cx} cy={cy} rx={w / 2} ry={h / 2} /> : <path d={outline(0)} />}
        </clipPath>
        <clipPath id={`${uid}-glassclip`}><rect x={gx} y={gy} width={gw} height={gh} /></clipPath>
      </defs>

      {/* cast shadow — Depth On only */}
      {depthOn && !isThumbnail && (
        isCirc
          ? <ellipse data-soft-cast-shadow="true" pointerEvents="none" cx={cx + p * 2} cy={cy + p * 2.6}
              rx={w / 2 + a * 1.2} ry={h / 2 + a * 1.2} fill="#241A10" opacity={0.26} filter={`url(#${uid}-blur)`} />
          : <path data-soft-cast-shadow="true" pointerEvents="none" d={outline(a * 1.15)}
              transform={`translate(${p * 2} ${p * 2.6})`} fill="#241A10"
              opacity={border === 'projecting' ? 0.34 : 0.26} filter={`url(#${uid}-blur)`} />
      )}

      {/* broad stone portal surround (outside bbox, capped) */}
      {isCirc
        ? <ellipse cx={cx} cy={cy} rx={w / 2 + a} ry={h / 2 + a} fill={`url(#${uid}-stone)`} stroke={stoneDark} strokeWidth={1} />
        : <path d={outline(a)} fill={`url(#${uid}-stone)`} stroke={stoneDark} strokeWidth={1} />}
      {/* stepped cornice head / keystone */}
      {!isThumbnail && (isArch || isCirc
        ? <path d={keystonePath} fill={stoneLight} stroke={stoneDark} strokeWidth={0.9} />
        : <path d={cornicePath} fill={`url(#${uid}-stone)`} stroke={stoneDark} strokeWidth={0.9} />)}
      {/* inner step highlight + stone joints */}
      <path d={isCirc || isArch ? ringPath(a * 0.28) : outline(a * 0.28)} fill="none"
        stroke={stoneLight} strokeWidth={Math.max(1, a * 0.20)} />
      {!minimal && !isThumbnail && !isArch && !isCirc && (
        <path d={[0.25, 0.5, 0.75].map((t) => `M ${x - a} ${y + h * t} H ${x} M ${x + w} ${y + h * t} H ${x + w + a}`).join(' ')
          + [0.25, 0.5, 0.75].map((t) => ` M ${x + w * t} ${y - a} V ${y}`).join('')}
          fill="none" stroke={stoneDark} strokeOpacity={0.4} strokeWidth={0.7} />
      )}
      {/* bronze inlay */}
      <path d={bronzePath} fill="none" stroke={accent} strokeWidth={Math.max(1, a * 0.17)} />

      <g clipPath={`url(#${uid}-clip)`}>
        {/* deep splayed reveal */}
        <polygon points={`${x},${y} ${x + reveal},${y + reveal} ${x + reveal},${y + h - reveal} ${x},${y + h}`} fill={`url(#${uid}-reveal-l)`} />
        <polygon points={`${x + w},${y} ${x + w - reveal},${y + reveal} ${x + w - reveal},${y + h - reveal} ${x + w},${y + h}`} fill={`url(#${uid}-reveal-r)`} />
        <polygon points={`${x},${y} ${x + w},${y} ${x + w - reveal},${y + reveal} ${x + reveal},${y + reveal}`} fill="#0D0A07" />
        <polygon points={`${x},${y + h} ${x + w},${y + h} ${x + w - reveal},${y + h - reveal} ${x + reveal},${y + h - reveal}`} fill={shade(stone, 0.78)} />

        {/* bronze-dark frame profile with bevel light */}
        <rect x={x + reveal} y={y + reveal} width={w - reveal * 2} height={h - reveal * 2} fill={frame} />

        {/* interior + glass (sheen translucent only) */}
        <g clipPath={`url(#${uid}-glassclip)`}>
          <rect x={gx} y={gy} width={gw} height={gh} fill={`url(#${uid}-glass)`} />
          {!minimal && (
            <>
              <rect x={gx + gw * 0.15} y={gy + gh * 0.13} width={gw * 0.70} height={gh * 0.60}
                fill="none" stroke="#F0DFBC" strokeOpacity={0.30} strokeWidth={Math.max(0.8, p * 0.5)} />
              <ellipse cx={cx} cy={gy + gh * 0.30} rx={gw * 0.20} ry={gh * 0.12}
                fill="#FFD98A" opacity={depthOn ? 0.18 : 0.08} filter={`url(#${uid}-blur)`} />
              <polygon points={`${gx},${gy + gh} ${gx + gw * 0.28},${gy + gh * 0.76} ${gx + gw * 0.72},${gy + gh * 0.76} ${gx + gw},${gy + gh}`}
                fill="#E9DCC4" opacity={0.16} />
            </>
          )}
          <path d={drapeFill(0)} fill={`url(#${uid}-drape)`} opacity={curtains ? 0.97 : 0.88} />
          <path d={drapeFill(1)} fill={`url(#${uid}-drape)`} opacity={curtains ? 0.97 : 0.88} />
          <path d={foldPath} fill="none" stroke="#6E4F2E" strokeOpacity={0.5} strokeWidth={Math.max(0.6, p * 0.45)} />
          {curtains && <path d={sheerPath} fill="none" stroke="#FFF6DE" strokeOpacity={0.42} strokeWidth={Math.max(0.7, p * 0.55)} />}
          {openAmt > 0.02 && (
            <rect x={gx + sashW * (divisions - 1)} y={gy} width={sashW * openAmt} height={gh} fill="#0B0806" opacity={0.9} />
          )}
          {/* LED cove wash under the head */}
          {depthOn && !isThumbnail && (
            <polygon points={`${gx},${gy} ${gx + gw},${gy} ${gx + gw * 0.86},${gy + gh * 0.30} ${gx + gw * 0.14},${gy + gh * 0.30}`}
              fill="#FFC978" opacity={0.20} />
          )}
          {/* layered sky-reflection sheen */}
          <polygon points={`${gx},${gy + gh * 0.58} ${gx + gw * 0.44},${gy} ${gx + gw * 0.72},${gy} ${gx + gw * 0.20},${gy + gh} ${gx},${gy + gh}`}
            fill={`url(#${uid}-sheen)`} opacity={depthOn ? 0.55 : 0.28} />
          <polygon points={`${gx + gw * 0.56},${gy + gh} ${gx + gw * 0.88},${gy} ${gx + gw * 0.98},${gy} ${gx + gw * 0.70},${gy + gh}`}
            fill="#FFFFFF" opacity={depthOn ? 0.20 : 0.10} />
        </g>

        {/* sashes: profile, bronze glazing bead, bevel highlight */}
        {Array.from({ length: divisions }).map((_, i) => {
          const sx = gx + i * sashW - (openAmt > 0.02 && i === divisions - 1 && isSliding ? sashW * openAmt * 0.85 : 0);
          return (
            <g key={i}>
              <rect x={sx + sw2 / 2} y={gy + sw2 / 2} width={Math.max(1, sashW - sw2)} height={Math.max(1, gh - sw2)}
                fill="none" stroke={frame} strokeWidth={sw2} />
              <rect x={sx + sw2 + 0.6} y={gy + sw2 + 0.6} width={Math.max(1, sashW - sw2 * 2 - 1.2)} height={Math.max(1, gh - sw2 * 2 - 1.2)}
                fill="none" stroke={accent} strokeOpacity={0.8} strokeWidth={Math.max(0.7, p * 0.42)} />
              <path d={`M ${sx + sw2 * 0.28} ${gy + gh} V ${gy} H ${sx + sashW}`} fill="none"
                stroke={frameLight} strokeWidth={Math.max(0.7, sw2 * 0.3)} opacity={0.85} />
            </g>
          );
        })}
        {style === 'french-casement' && (
          <path d={Array.from({ length: divisions }, (_, i) =>
            [0.25, 0.5, 0.75].map((t) => `M ${gx + i * sashW + sw2} ${gy + gh * t} H ${gx + (i + 1) * sashW - sw2}`).join(' ')).join(' ')}
            fill="none" stroke={frame} strokeWidth={Math.max(1.1, sw2 * 0.62)} />
        )}
        {/* sliding track lines */}
        {isSliding && (
          <path d={`M ${gx} ${gy + sw2 * 0.5} H ${gx + gw} M ${gx} ${gy + gh - sw2 * 0.5} H ${gx + gw}`}
            fill="none" stroke={accentLight} strokeOpacity={0.65} strokeWidth={Math.max(0.7, p * 0.4)} />
        )}
        {/* transom / spring-line / centre rails with bronze bead */}
        {transoms.some((t) => t > 0.04 && t < 0.96) && (
          <>
            <path d={transoms.filter((t) => t > 0.04 && t < 0.96)
              .map((t) => `M ${gx} ${gy + gh * t - f * 0.42} H ${gx + gw} V ${gy + gh * t + f * 0.42} H ${gx} Z`).join(' ')}
              fill={frame} />
            <path d={transoms.filter((t) => t > 0.04 && t < 0.96)
              .map((t) => `M ${gx} ${gy + gh * t + f * 0.42} H ${gx + gw}`).join(' ')}
              fill="none" stroke={accent} strokeWidth={Math.max(0.7, p * 0.42)} />
          </>
        )}
        {/* hardware */}
        {handlePath && <path d={handlePath} fill={accent} stroke={shade(accent, 0.55)} strokeWidth={0.6} />}
        {handleHi && <path d={handleHi} fill={accentLight} />}
        {/* safety grill in front, with rim highlight */}
        {grillPath && (
          <>
            <path d={grillPath} fill="none" stroke="#241E18" strokeWidth={Math.max(1.3, p * 0.75)} />
            <path d={grillPath} fill="none" stroke="#FFFFFF" strokeOpacity={0.22}
              strokeWidth={Math.max(0.5, p * 0.3)} transform="translate(0.8 0)" />
          </>
        )}
        {/* LED cove strip under the head / arch */}
        {!isThumbnail && (isArch || isCirc
          ? <path d={isCirc
              ? `M ${cx - w * 0.36} ${cy - h * 0.30} A ${w / 2 - reveal} ${h / 2 - reveal} 0 0 1 ${cx + w * 0.36} ${cy - h * 0.30}`
              : `M ${x + reveal + f} ${y + archR} A ${archR - reveal - f} ${archR - reveal - f} 0 0 1 ${x + w - reveal - f} ${y + archR}`}
              fill="none" stroke="#FFD98A" strokeWidth={Math.max(1.4, a * 0.20)} strokeLinecap="round" />
          : <rect x={gx + gw * 0.04} y={y + reveal * 0.38} width={gw * 0.92} height={Math.max(1.4, a * 0.20)}
              rx={a * 0.1} fill="#FFD98A" />)}
        {/* inner AO at glass edges */}
        <path d={`M ${gx} ${gy + gh} V ${gy} H ${gx + gw}`} fill="none" stroke="#000000"
          strokeOpacity={depthOn ? 0.34 : 0.16} strokeWidth={Math.max(2, gh * 0.045)} />
      </g>

      {/* dark shadow-gap ring at the opening edge */}
      <path d={isCirc ? ringPath(0) : outline(0)} fill="none" stroke="#120D09"
        strokeWidth={Math.max(1.4, a * 0.34)} />

      {/* projecting sill + bronze drip + corbel brackets */}
      {depthOn && !isThumbnail && (
        <rect data-soft-cast-shadow="true" pointerEvents="none"
          x={cx - sillHalf} y={sillY + sillT + corbelH * 0.55} width={sillHalf * 2} height={Math.max(2.4, a * 0.5)}
          fill="#241A10" opacity={0.30} filter={`url(#${uid}-blur)`} />
      )}
      {!isThumbnail && <path d={corbelPath} fill={shade(stone, 0.88)} stroke={stoneDark} strokeWidth={0.8} />}
      <polygon points={`${cx - sillHalf},${sillY} ${cx + sillHalf},${sillY} ${cx + sillHalf - a * 0.55},${sillY + sillT} ${cx - sillHalf + a * 0.55},${sillY + sillT}`}
        fill={`url(#${uid}-sill)`} stroke={shade(sillCol, 0.58)} strokeWidth={0.8} />
      <path d={`M ${cx - sillHalf} ${sillY} H ${cx + sillHalf}`} fill="none"
        stroke={shade(sillCol, 1.28)} strokeWidth={Math.max(1, p * 0.55)} />
      <path d={`M ${cx - sillHalf + a * 0.4} ${sillY + sillT - Math.max(1, a * 0.16)} H ${cx + sillHalf - a * 0.4}`}
        fill="none" stroke={accent} strokeWidth={Math.max(1, a * 0.18)} />
    </g>
  );
}
