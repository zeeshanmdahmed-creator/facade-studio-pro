/**
 * Boss-grammar elements (v17.75) — original parametric SVG, true-depth 2D:
 * side returns, recessed reveals, contact shadow, and REAL see-through
 * holes (even-odd paths / unfilled cells, never a backing plate).
 * Primary = body, secondary = detail/glass/beam, accent = trim.
 * dynamicParams.density is the blue-grip count/length for each kind and
 * the same value rebuilds Studio 3D geometry.
 */
import type { ReactNode } from 'react';
import type { ElementKind } from '../lib/elements';
import { DEFAULT_ELEMENT_COLOR } from '../lib/colors';

export const BOSS_GRAMMAR_KINDS = [
  'x-beam-wall-washer', 'voronoi-cnc-jali', 'circle-cutout-pilaster',
  'slotted-ladder-pier', 'niche-bar-parapet', 't-post-glass-rail',
  'scalloped-twin-arch-fascia', 'checkered-ramp-steps',
] as const;

export function isBossGrammarKind(kind: string): boolean {
  return (BOSS_GRAMMAR_KINDS as readonly string[]).includes(kind);
}

export const BOSS_DENSITY_DEFAULT: Record<string, number> = {
  'x-beam-wall-washer': 8, 'voronoi-cnc-jali': 5, 'circle-cutout-pilaster': 5,
  'slotted-ladder-pier': 8, 'niche-bar-parapet': 4, 't-post-glass-rail': 8,
  'scalloped-twin-arch-fascia': 2, 'checkered-ramp-steps': 6,
};

export function bossDensity(kind: string, params?: Record<string, number>): number {
  const v = params?.density;
  return Math.max(1, Math.round(Number.isFinite(v) ? (v as number) : (BOSS_DENSITY_DEFAULT[kind] ?? 8)));
}

function shade(hex: string, f: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    .map((v) => Math.max(0, Math.min(255, Math.round(f < 1 ? v * f : v + (255 - v) * (f - 1)))));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

// deterministic jitter 0..1
const rnd = (i: number) => {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export interface BossGrammarSvgProps {
  kind: ElementKind;
  x: number; y: number; width: number; height: number;
  pxPerInch: number;
  color?: string; secondaryColor?: string; accentColor?: string;
  dynamicParams?: Record<string, number>;
  isThumbnail?: boolean;
}

export function BossGrammarSvg(p: BossGrammarSvgProps): ReactNode {
  const { kind, x, y, width: W, height: H, pxPerInch: px } = p;
  const body = p.color && p.color.toUpperCase() !== DEFAULT_ELEMENT_COLOR ? p.color : '#F4EFE4';
  const ink = '#1D1A16';
  const sw = p.isThumbnail ? 1.05 : 1.12;
  const swI = p.isThumbnail ? 0.75 : 0.82;
  const density = bossDensity(kind, p.dynamicParams);
  const ret = Math.min(W * 0.16, Math.max(2, 4 * px)); // side-return depth px

  if (kind === 'x-beam-wall-washer') {
    const fixture = p.color && p.color.toUpperCase() !== DEFAULT_ELEMENT_COLOR ? p.color : '#2B2620';
    const beam = p.secondaryColor ?? '#FFD98A';
    const core = p.accentColor ?? '#FFF3D6';
    const cx = x + W / 2, cy = y + H / 2;
    const reach = Math.min(1, density / 10);
    const bx = (W / 2) * reach, by = (H / 2) * reach;
    const fw = Math.max(3, Math.min(W * 0.16, 3.2 * px));
    const fh = Math.max(6, Math.min(H * 0.3, 9 * px));
    const dirs: [number, number][] = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    return (
      <g data-element-shape={kind}>
        {dirs.map(([sx, sy], i) => {
          const ex = cx + sx * bx, ey = cy + sy * by;
          const spread = Math.min(W, H) * 0.14;
          return (
            <g key={i} pointerEvents="none">
              <polygon points={`${cx},${cy} ${ex - sy * spread},${ey + sx * spread * 0.4} ${ex + sy * spread},${ey - sx * spread * 0.4}`} fill={beam} fillOpacity={0.34} />
              <polygon points={`${cx},${cy} ${ex - sy * spread * 0.45},${ey + sx * spread * 0.2} ${ex + sy * spread * 0.45},${ey - sx * spread * 0.2}`} fill={core} fillOpacity={0.55} />
              <circle cx={ex} cy={ey} r={spread * 0.55} fill={beam} fillOpacity={0.3} />
            </g>
          );
        })}
        <rect x={cx - fw / 2 + ret * 0.35} y={cy - fh / 2 + ret * 0.35} width={fw} height={fh} rx={fw * 0.3} fill={shade(fixture, 0.55)} />
        <rect x={cx - fw / 2} y={cy - fh / 2} width={fw} height={fh} rx={fw * 0.3} fill={fixture} stroke={ink} strokeWidth={sw} />
        <rect x={cx - fw * 0.28} y={cy - fh * 0.36} width={fw * 0.56} height={fh * 0.72} rx={fw * 0.2} fill={core} fillOpacity={0.92} />
        <line x1={cx - fw / 2 + 1} y1={cy - fh / 2 + 1} x2={cx - fw / 2 + 1} y2={cy + fh / 2 - 1} stroke="#FFFFFF" strokeOpacity={0.5} strokeWidth={0.8} />
      </g>
    );
  }

  if (kind === 'voronoi-cnc-jali') {
    const frame = p.accentColor ?? '#B5895E';
    const cols = Math.max(2, Math.min(12, density));
    const rows = Math.max(2, Math.round(cols * (H / Math.max(1, W))));
    const fx = x + ret, fw2 = W - ret;
    const cellW = fw2 / cols, cellH = H / rows;
    const cells: ReactNode[] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const cx = fx + (c + 0.5) * cellW, cy = y + (r + 0.5) * cellH;
      const rx = cellW * (0.34 + rnd(i + 3) * 0.14), ry = cellH * (0.34 + rnd(i + 7) * 0.14);
      const pts: string[] = [];
      const n = 7;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + rnd(i * 9 + k) * 0.5;
        const rr = 0.78 + rnd(i * 13 + k + 40) * 0.34;
        pts.push(`${(cx + Math.cos(a) * rx * rr).toFixed(1)},${(cy + Math.sin(a) * ry * rr).toFixed(1)}`);
      }
      cells.push(
        <g key={i}>
          <polygon points={pts.join(' ')} fill="none" stroke={shade(body, 0.55)} strokeOpacity={0.55}
            strokeWidth={Math.max(1.6, Math.min(cellW, cellH) * 0.2)} transform={`translate(${ret * 0.45} ${ret * 0.45})`} />
          <polygon points={pts.join(' ')} fill="none" stroke={body}
            strokeWidth={Math.max(1.8, Math.min(cellW, cellH) * 0.24)} strokeLinejoin="round" />
          <polygon points={pts.join(' ')} fill="none" stroke={ink} strokeOpacity={0.65} strokeWidth={swI} strokeLinejoin="round" />
        </g>,
      );
    }
    return (
      <g data-element-shape={kind}>
        <polygon points={`${fx + fw2},${y} ${x + W},${y + ret} ${x + W},${y + H} ${fx + fw2},${y + H - ret}`} fill={shade(body, 0.72)} stroke={ink} strokeWidth={swI} />
        {cells}
        <rect x={fx} y={y} width={fw2} height={H} fill="none" stroke={frame} strokeWidth={Math.max(2, 2.4 * px)} />
        <rect x={fx} y={y} width={fw2} height={H} fill="none" stroke={ink} strokeWidth={sw} />
      </g>
    );
  }

  if (kind === 'circle-cutout-pilaster' || kind === 'slotted-ladder-pier') {
    const reveal = p.secondaryColor ?? '#2B2620';
    const trim = p.accentColor ?? '#B5895E';
    const fx = x, fw2 = W - ret;
    const capH = Math.max(3, Math.min(H * 0.05, 5 * px));
    const innerY = y + capH, innerH = H - capH * 2;
    const count = Math.max(1, Math.min(16, density));
    let holes = '';
    const details: ReactNode[] = [];
    for (let i = 0; i < count; i++) {
      const cy = innerY + ((i + 0.5) * innerH) / count;
      if (kind === 'circle-cutout-pilaster') {
        const r = Math.min(fw2 * 0.3, (innerH / count) * 0.36);
        holes += ` M ${fx + fw2 / 2 - r} ${cy} a ${r} ${r} 0 1 0 ${r * 2} 0 a ${r} ${r} 0 1 0 ${-r * 2} 0`;
        details.push(
          <g key={i} pointerEvents="none">
            <circle cx={fx + fw2 / 2 + ret * 0.4} cy={cy + ret * 0.4} r={r} fill="none" stroke={reveal} strokeOpacity={0.75} strokeWidth={Math.max(1.4, ret * 0.55)} />
            <circle cx={fx + fw2 / 2} cy={cy} r={r} fill="none" stroke={ink} strokeWidth={swI} />
            <path d={`M ${fx + fw2 / 2 - r * 0.72} ${cy - r * 0.72} A ${r} ${r} 0 0 1 ${fx + fw2 / 2 + r * 0.72} ${cy - r * 0.72}`} fill="none" stroke="#FFFFFF" strokeOpacity={0.65} strokeWidth={1} />
          </g>,
        );
      } else {
        const swd = fw2 * 0.58, sh = Math.min((innerH / count) * 0.42, 4.5 * px + 2);
        const sx = fx + (fw2 - swd) / 2, sy = cy - sh / 2;
        holes += ` M ${sx} ${sy} h ${swd} v ${sh} h ${-swd} Z`;
        details.push(
          <g key={i} pointerEvents="none">
            <rect x={sx + ret * 0.4} y={sy + ret * 0.4} width={swd} height={sh} fill="none" stroke={reveal} strokeOpacity={0.8} strokeWidth={Math.max(1.2, ret * 0.5)} />
            <rect x={sx} y={sy} width={swd} height={sh} fill="none" stroke={ink} strokeWidth={swI} />
            <line x1={sx + 1} y1={sy + sh - 1} x2={sx + swd - 1} y2={sy + sh - 1} stroke="#FFFFFF" strokeOpacity={0.6} strokeWidth={0.9} />
          </g>,
        );
      }
    }
    return (
      <g data-element-shape={kind}>
        <polygon points={`${fx + fw2},${y} ${x + W},${y + ret} ${x + W},${y + H} ${fx + fw2},${y + H - ret}`} fill={shade(body, 0.7)} stroke={ink} strokeWidth={swI} />
        <path d={`M ${fx} ${y} h ${fw2} v ${H} h ${-fw2} Z${holes}`} fill={body} fillRule="evenodd" stroke={ink} strokeWidth={sw} />
        <rect x={fx} y={y} width={fw2 * 0.2} height={H} fill="#FFFFFF" fillOpacity={0.16} pointerEvents="none" />
        <rect x={fx + fw2 * 0.8} y={y} width={fw2 * 0.2} height={H} fill={ink} fillOpacity={0.1} pointerEvents="none" />
        {details}
        <rect x={fx - ret * 0.25} y={y} width={fw2 + ret * 0.5} height={capH} fill={trim} stroke={ink} strokeWidth={swI} />
        <rect x={fx - ret * 0.25} y={y + H - capH} width={fw2 + ret * 0.5} height={capH} fill={trim} stroke={ink} strokeWidth={swI} />
      </g>
    );
  }

  if (kind === 'niche-bar-parapet') {
    const bar = p.secondaryColor ?? '#2B2620';
    const coping = p.accentColor ?? '#B5895E';
    const fx = x, fw2 = W - ret;
    const copeH = Math.max(3, Math.min(H * 0.12, 4 * px));
    const barZoneH = H * 0.34;
    const nicheY = y + copeH + barZoneH, nicheH = H - copeH - barZoneH;
    const count = Math.max(1, Math.min(10, density));
    let holes = '';
    const details: ReactNode[] = [];
    for (let i = 0; i < count; i++) {
      const seg = fw2 / count;
      const s = Math.min(seg * 0.52, nicheH * 0.62);
      const sx = fx + seg * i + (seg - s) / 2, sy = nicheY + (nicheH - s) / 2;
      holes += ` M ${sx} ${sy} h ${s} v ${s} h ${-s} Z`;
      details.push(
        <g key={i} pointerEvents="none">
          <rect x={sx + ret * 0.4} y={sy + ret * 0.4} width={s} height={s} fill="none" stroke={bar} strokeOpacity={0.7} strokeWidth={Math.max(1.2, ret * 0.5)} />
          <rect x={sx} y={sy} width={s} height={s} fill="none" stroke={ink} strokeWidth={swI} />
        </g>,
      );
    }
    return (
      <g data-element-shape={kind}>
        <polygon points={`${fx + fw2},${y + copeH} ${x + W},${y + copeH + ret} ${x + W},${y + H} ${fx + fw2},${y + H - ret}`} fill={shade(body, 0.7)} stroke={ink} strokeWidth={swI} />
        <path d={`M ${fx} ${y + copeH} h ${fw2} v ${H - copeH} h ${-fw2} Z${holes}`} fill={body} fillRule="evenodd" stroke={ink} strokeWidth={sw} />
        {[0.22, 0.5, 0.78].map((f, i) => (
          <g key={i}>
            <rect x={fx + 2} y={y + copeH + barZoneH * f} width={fw2 - 4} height={Math.max(1.8, 1.6 * px)} fill={bar} stroke={ink} strokeWidth={0.5} />
            <rect x={fx + 2} y={y + copeH + barZoneH * f} width={fw2 - 4} height={1} fill="#FFFFFF" fillOpacity={0.45} pointerEvents="none" />
          </g>
        ))}
        {details}
        <rect x={fx - ret * 0.3} y={y} width={fw2 + ret * 0.6} height={copeH} fill={coping} stroke={ink} strokeWidth={sw} />
        <rect x={fx} y={y + H - Math.max(2, copeH * 0.55)} width={fw2} height={Math.max(2, copeH * 0.55)} fill={shade(body, 0.82)} pointerEvents="none" />
      </g>
    );
  }

  if (kind === 't-post-glass-rail') {
    const glass = p.secondaryColor ?? '#24333F';
    const rail = p.accentColor ?? '#2B2620';
    const fx = x, fw2 = W - ret;
    const railH = Math.max(3, Math.min(H * 0.1, 3.5 * px));
    const upH = Math.max(3, H * 0.16);
    const postW = Math.min(fw2 * 0.3, Math.max(4, density * px * 0.9));
    const postX = fx + (fw2 - postW) / 2;
    const glassY = y + railH, glassH = H - railH - upH;
    return (
      <g data-element-shape={kind}>
        <polygon points={`${fx + fw2},${glassY} ${x + W},${glassY + ret} ${x + W},${y + H} ${fx + fw2},${y + H - ret}`} fill={glass} fillOpacity={0.55} stroke={ink} strokeWidth={swI} />
        <rect x={fx + 1} y={glassY} width={fw2 - 2} height={glassH} fill={glass} fillOpacity={0.82} stroke={ink} strokeWidth={swI} />
        <polygon points={`${fx + fw2 * 0.08},${glassY + glassH} ${fx + fw2 * 0.34},${glassY} ${fx + fw2 * 0.46},${glassY} ${fx + fw2 * 0.2},${glassY + glassH}`} fill="#FFFFFF" fillOpacity={0.16} pointerEvents="none" />
        <polygon points={`${fx + fw2 * 0.62},${glassY + glassH} ${fx + fw2 * 0.8},${glassY} ${fx + fw2 * 0.88},${glassY} ${fx + fw2 * 0.7},${glassY + glassH}`} fill="#FFFFFF" fillOpacity={0.12} pointerEvents="none" />
        {/* T post: stem + wide cap */}
        <rect x={postX + ret * 0.35} y={y + ret * 0.35} width={postW} height={H - upH} fill={shade(body, 0.62)} />
        <rect x={postX} y={y} width={postW} height={H - upH} fill={body} stroke={ink} strokeWidth={sw} />
        <rect x={postX - postW * 0.55} y={y} width={postW * 2.1} height={railH * 1.15} fill={body} stroke={ink} strokeWidth={sw} />
        <rect x={postX + postW * 0.12} y={y + railH} width={postW * 0.2} height={glassH} fill="#FFFFFF" fillOpacity={0.35} pointerEvents="none" />
        <rect x={fx} y={y} width={fw2} height={railH} fill={rail} stroke={ink} strokeWidth={swI} />
        <rect x={fx} y={y + H - upH} width={fw2} height={upH} fill={body} stroke={ink} strokeWidth={sw} />
      </g>
    );
  }

  if (kind === 'scalloped-twin-arch-fascia') {
    const soffit = p.secondaryColor ?? '#8A5A38';
    const lamp = p.accentColor ?? '#FFD98A';
    const count = Math.max(1, Math.min(6, density));
    const seg = W / count;
    const archR = Math.min(seg / 2, H * 0.72);
    const yb = y + H;
    const fasciaPath = (ox: number, oy: number) => {
      let d = `M ${x + ox} ${y + oy} H ${x + W + ox} V ${yb + oy}`;
      for (let i = count - 1; i >= 0; i--) {
        const x1 = x + ox + seg * (i + 1), x0 = x + ox + seg * i;
        const mx0 = x0 + (seg - archR * 2) / 2, mx1 = x1 - (seg - archR * 2) / 2;
        d += ` L ${mx1} ${yb + oy} A ${archR} ${archR} 0 0 0 ${mx0} ${yb + oy} L ${x0} ${yb + oy}`;
      }
      return d + ' Z';
    };
    return (
      <g data-element-shape={kind}>
        <path d={fasciaPath(ret * 0.7, ret * 0.7)} fill={soffit} stroke={ink} strokeWidth={swI} />
        <path d={fasciaPath(0, 0)} fill={body} stroke={ink} strokeWidth={sw} />
        <rect x={x} y={y} width={W} height={Math.max(2, H * 0.14)} fill="#FFFFFF" fillOpacity={0.28} pointerEvents="none" />
        {Array.from({ length: count }, (_, i) => {
          const cx = x + seg * (i + 0.5);
          return (
            <g key={i} pointerEvents="none">
              <line x1={cx} y1={yb - archR * 1.55} x2={cx} y2={yb - archR * 0.72} stroke={ink} strokeWidth={0.8} />
              <circle cx={cx} cy={yb - archR * 0.58} r={Math.max(1.8, Math.min(4, 2 * px))} fill={lamp} stroke={ink} strokeWidth={0.6} />
              <circle cx={cx} cy={yb - archR * 0.58} r={Math.max(3.5, Math.min(8, 4 * px))} fill={lamp} fillOpacity={0.25} />
            </g>
          );
        })}
      </g>
    );
  }

  // checkered-ramp-steps
  const dark = p.secondaryColor ?? '#2B2620';
  const kerb = p.accentColor ?? '#B5895E';
  const rampW = W * 0.72, stepsX = x + rampW;
  const cols = Math.max(2, Math.min(16, density));
  const rows = 4;
  const topInset = rampW * 0.14;
  const tiles: ReactNode[] = [];
  for (let r = 0; r < rows; r++) {
    const t0 = r / rows, t1 = (r + 1) / rows;
    const y0 = y + H * (1 - Math.pow(1 - t0, 1.35));
    const y1 = y + H * (1 - Math.pow(1 - t1, 1.35));
    const inset0 = topInset * (1 - t0), inset1 = topInset * (1 - t1);
    for (let c = 0; c < cols; c++) {
      const xa0 = x + inset0 + ((rampW - inset0 * 2) * c) / cols;
      const xa1 = x + inset0 + ((rampW - inset0 * 2) * (c + 1)) / cols;
      const xb0 = x + inset1 + ((rampW - inset1 * 2) * c) / cols;
      const xb1 = x + inset1 + ((rampW - inset1 * 2) * (c + 1)) / cols;
      tiles.push(
        <polygon key={`${r}-${c}`}
          points={`${xa0},${y0} ${xa1},${y0} ${xb1},${y1} ${xb0},${y1}`}
          fill={(r + c) % 2 ? dark : body} stroke={ink} strokeOpacity={0.55} strokeWidth={swI} />,
      );
    }
  }
  return (
    <g data-element-shape={kind}>
      {tiles}
      <polygon points={`${x},${y + H} ${x + topInset},${y} ${x + topInset + Math.max(3, ret)},${y} ${x + Math.max(3, ret)},${y + H}`} fill={kerb} stroke={ink} strokeWidth={swI} />
      <polygon points={`${x + rampW},${y + H} ${x + rampW - topInset},${y} ${x + rampW - topInset - Math.max(3, ret)},${y} ${x + rampW - Math.max(3, ret)},${y + H}`} fill={shade(kerb, 0.78)} stroke={ink} strokeWidth={swI} />
      <polygon points={`${x},${y + H} ${x + rampW},${y + H} ${x + rampW - topInset},${y} ${x + topInset},${y}`} fill="#FFFFFF" fillOpacity={0.07} pointerEvents="none" />
      {[0, 1, 2].map((i) => {
        const sh = H / 3, sy = y + H - sh * (i + 1);
        return (
          <g key={i}>
            <rect x={stepsX + i * ret * 0.5} y={sy} width={W * 0.28 - i * ret * 0.5} height={sh} fill={shade(body, 0.92 - i * 0.07)} stroke={ink} strokeWidth={swI} />
            <rect x={stepsX + i * ret * 0.5} y={sy} width={W * 0.28 - i * ret * 0.5} height={Math.max(2, sh * 0.3)} fill={i % 2 ? dark : kerb} fillOpacity={0.85} />
          </g>
        );
      })}
    </g>
  );
}
