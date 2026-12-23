/**
 * Ref-9 elements (2026-12-23, Zeeshan's 9 reference images).
 * Why image 1 reads 3D in 2D: visible slab soffit (underside plane),
 * side-return walls, soft contact shadow under cantilevers, large
 * uncluttered masses, diagonal glass reflection, warm muted palette.
 * These elements bake that true-depth read into the 2D view; matching
 * parametric 3D builders live in ThreeDPreview (buildRef9Element).
 * Holes (perforated / geometric screens) stay see-through: no backing.
 */
import type { ReactNode } from 'react';
import type { ElementKind } from '../lib/elements';

export const REF9_KINDS: readonly ElementKind[] = [
  'cantilever-soffit-slab',
  'side-return-wall',
  'perforated-metal-screen',
  'rounded-frame-balcony',
  'arched-soffit-balcony',
  'timber-louver-shutters',
  'geometric-laser-screen',
  'car-silhouette',
  'scale-figure',
];

const INK = '#3A352E';
const WOOD = '#A9713F';
const WOOD_D = '#7C4F2A';

function foliage(x: number, y: number, w: number, seed: number): ReactNode {
  const blobs: ReactNode[] = [];
  const n = Math.max(5, Math.round(w / 14));
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const r = 5 + ((seed * (i + 3)) % 7);
    blobs.push(
      <circle key={i} cx={x + t * w} cy={y - (i % 3) * 3} r={r}
        fill={i % 2 ? '#6E9A52' : '#527A3E'} fillOpacity={0.92} />
    );
    blobs.push(
      <circle key={`h${i}`} cx={x + t * w - r * 0.3} cy={y - (i % 3) * 3 - r * 0.35} r={r * 0.45}
        fill="#93BC74" fillOpacity={0.85} />
    );
  }
  return <g>{blobs}</g>;
}

function glassPanes(x: number, y: number, w: number, h: number, panes: number): ReactNode {
  const pw = w / panes;
  const out: ReactNode[] = [
    <rect key="bg" x={x} y={y} width={w} height={h} fill="#5B6B72" />,
    <rect key="warm" x={x} y={y} width={w} height={h} fill="#C8A87E" fillOpacity={0.28} />,
  ];
  for (let i = 0; i < panes; i++) {
    const px = x + i * pw;
    out.push(
      <polygon key={`r${i}`}
        points={`${px + pw * 0.12},${y + h} ${px + pw * 0.55},${y} ${px + pw * 0.82},${y} ${px + pw * 0.4},${y + h}`}
        fill="#FFFFFF" fillOpacity={0.20} />
    );
    if (i > 0) out.push(<rect key={`m${i}`} x={px - 1.1} y={y} width={2.2} height={h} fill={INK} />);
  }
  out.push(<rect key="fr" x={x} y={y} width={w} height={h} fill="none" stroke={INK} strokeWidth={2} />);
  return <g>{out}</g>;
}

export function Ref9ElementSvg({ kind, x, y, width: w, height: h, color }: {
  kind: ElementKind; x: number; y: number; width: number; height: number; color: string;
}): ReactNode {
  const c = color || '#F3EDE2';
  switch (kind) {
    case 'cantilever-soffit-slab': {
      // Front fascia + visible underside (soffit) trapezoid + side returns
      // + soft layered contact shadow: the image-1 depth cue.
      const fascia = h * 0.42;
      const inset = Math.min(w * 0.06, h * 0.9);
      const lights = [0.22, 0.5, 0.78];
      return (
        <g data-element-shape={kind}>
          <rect x={x + inset * 0.4} y={y + h * 0.86} width={w - inset * 0.8} height={h * 0.34} fill="#241E16" fillOpacity={0.16} />
          <rect x={x + inset * 0.7} y={y + h * 0.8} width={w - inset * 1.4} height={h * 0.3} fill="#241E16" fillOpacity={0.14} />
          <polygon points={`${x},${y + fascia} ${x + w},${y + fascia} ${x + w - inset},${y + h} ${x + inset},${y + h}`}
            fill={WOOD} stroke={INK} strokeWidth={1.2} />
          {Array.from({ length: 9 }, (_, i) => {
            const t = (i + 1) / 10;
            return <line key={i} x1={x + w * t} y1={y + fascia} x2={x + inset + (w - inset * 2) * t} y2={y + h}
              stroke={WOOD_D} strokeWidth={0.8} strokeOpacity={0.55} />;
          })}
          {lights.map((t, i) => (
            <g key={i}>
              <circle cx={x + inset + (w - inset * 2) * t} cy={y + fascia + (h - fascia) * 0.55} r={Math.max(2.4, h * 0.11)} fill="#FFE2B0" fillOpacity={0.5} />
              <circle cx={x + inset + (w - inset * 2) * t} cy={y + fascia + (h - fascia) * 0.55} r={Math.max(1.2, h * 0.055)} fill="#FFF3D6" />
            </g>
          ))}
          <rect x={x} y={y} width={w} height={fascia} fill={c} stroke={INK} strokeWidth={1.4} />
          <rect x={x} y={y} width={w} height={Math.max(2, fascia * 0.22)} fill="#FFFFFF" fillOpacity={0.55} />
          <rect x={x} y={y + fascia - Math.max(2, fascia * 0.18)} width={w} height={Math.max(2, fascia * 0.18)} fill="#241E16" fillOpacity={0.22} />
        </g>
      );
    }
    case 'side-return-wall': {
      const slant = Math.min(w * 0.55, h * 0.16);
      return (
        <g data-element-shape={kind}>
          <polygon points={`${x},${y + slant} ${x + w},${y} ${x + w},${y + h} ${x},${y + h}`}
            fill={c} stroke={INK} strokeWidth={1.3} />
          <polygon points={`${x},${y + slant} ${x + w},${y} ${x + w},${y + h} ${x},${y + h}`}
            fill="#241E16" fillOpacity={0.20} />
          <polygon points={`${x + w * 0.55},${y + slant * 0.45} ${x + w},${y} ${x + w},${y + h} ${x + w * 0.55},${y + h}`}
            fill="#241E16" fillOpacity={0.13} />
          {Array.from({ length: 5 }, (_, i) => {
            const gy = y + (h * (i + 1)) / 6;
            return <line key={i} x1={x} y1={gy + slant * 0.4} x2={x + w} y2={gy} stroke={INK} strokeWidth={0.7} strokeOpacity={0.28} />;
          })}
          <line x1={x} y1={y + slant} x2={x} y2={y + h} stroke="#FFFFFF" strokeWidth={2} strokeOpacity={0.6} />
        </g>
      );
    }
    case 'perforated-metal-screen': {
      const cols = Math.max(8, Math.round(w / 9));
      const rows = Math.max(10, Math.round(h / 9));
      const dots: ReactNode[] = [];
      for (let r = 0; r < rows; r++) for (let cc = 0; cc < cols; cc++) {
        dots.push(<circle key={`${r}-${cc}`}
          cx={x + ((cc + 0.5) * w) / cols} cy={y + ((r + 0.5) * h) / rows}
          r={Math.min(w / cols, h / rows) * 0.22} fill={INK} fillOpacity={0.78} />);
      }
      return (
        <g data-element-shape={kind}>
          <rect x={x} y={y} width={w} height={h} fill="#FFFFFF" fillOpacity={0.10} />
          {dots}
          {[1, 2].map((i) => <line key={`v${i}`} x1={x + (w * i) / 3} y1={y} x2={x + (w * i) / 3} y2={y + h} stroke={INK} strokeWidth={2.4} />)}
          {[1, 2, 3].map((i) => <line key={`h${i}`} x1={x} y1={y + (h * i) / 4} x2={x + w} y2={y + (h * i) / 4} stroke={INK} strokeWidth={2.4} />)}
          <rect x={x} y={y} width={w} height={h} fill="none" stroke={c} strokeWidth={Math.max(4, w * 0.045)} />
          <rect x={x} y={y} width={w} height={h} fill="none" stroke={INK} strokeWidth={1.4} />
        </g>
      );
    }
    case 'rounded-frame-balcony': {
      const r = Math.min(w, h) * 0.16;
      const t = Math.max(7, Math.min(w, h) * 0.09);
      return (
        <g data-element-shape={kind}>
          <rect x={x + 3} y={y + h - 2} width={w - 6} height={Math.max(4, h * 0.05)} fill="#241E16" fillOpacity={0.18} />
          <rect x={x} y={y} width={w} height={h} rx={r} fill={c} stroke={INK} strokeWidth={1.5} />
          <rect x={x + t} y={y + t} width={w - t * 2} height={h * 0.16} fill={WOOD} />
          {glassPanes(x + t, y + t + h * 0.16, w - t * 2, h - t * 2 - h * 0.30, 3)}
          <rect x={x + t} y={y + h - t - h * 0.14} width={w - t * 2} height={h * 0.14} fill={WOOD} stroke={INK} strokeWidth={1} />
          {foliage(x + t + 4, y + h - t - h * 0.14, w - t * 2 - 8, 7)}
          <rect x={x} y={y} width={w * 0.1} height={h} rx={r} fill="#FFFFFF" fillOpacity={0.35} />
        </g>
      );
    }
    case 'arched-soffit-balcony': {
      const archH = h * 0.30;
      const t = Math.max(6, w * 0.05);
      const path = `M ${x} ${y + h} L ${x} ${y + archH} Q ${x} ${y} ${x + w / 2} ${y} Q ${x + w} ${y} ${x + w} ${y + archH} L ${x + w} ${y + h} Z`;
      return (
        <g data-element-shape={kind}>
          <rect x={x + 3} y={y + h - 2} width={w - 6} height={Math.max(4, h * 0.05)} fill="#241E16" fillOpacity={0.18} />
          <path d={path} fill={c} stroke={INK} strokeWidth={1.5} />
          <path d={`M ${x + t} ${y + archH + t} Q ${x + t} ${y + t} ${x + w / 2} ${y + t} Q ${x + w - t} ${y + t} ${x + w - t} ${y + archH + t} L ${x + w - t} ${y + archH + t * 2.2} Q ${x + w / 2} ${y + t * 3.4} ${x + t} ${y + archH + t * 2.2} Z`}
            fill={WOOD} stroke={WOOD_D} strokeWidth={0.8} />
          <circle cx={x + w / 2} cy={y + archH * 0.62} r={Math.max(2, w * 0.016)} fill="#FFF3D6" />
          {glassPanes(x + t, y + archH + t * 2.2, w - t * 2, h - archH - t * 3.6 - h * 0.13, 4)}
          <rect x={x + t * 0.6} y={y + h - h * 0.13} width={w - t * 1.2} height={h * 0.13} fill={WOOD} stroke={INK} strokeWidth={1} />
          {foliage(x + t + 4, y + h - h * 0.13, w - t * 2 - 8, 11)}
        </g>
      );
    }
    case 'timber-louver-shutters': {
      const panels = 4;
      const pw = w / panels;
      const out: ReactNode[] = [];
      for (let i = 0; i < panels; i++) {
        const px = x + i * pw;
        out.push(<rect key={`p${i}`} x={px} y={y} width={pw} height={h}
          fill={i % 2 ? WOOD_D : WOOD} stroke={INK} strokeWidth={1.2} />);
        const slats = Math.max(6, Math.round(h / 10));
        for (let s = 1; s < slats; s++) {
          out.push(<line key={`s${i}-${s}`} x1={px + 2} y1={y + (h * s) / slats}
            x2={px + pw - 2} y2={y + (h * s) / slats + (i % 2 ? 2.5 : -2.5)}
            stroke="#4A2E17" strokeWidth={1} strokeOpacity={0.65} />);
        }
        out.push(<rect key={`hl${i}`} x={px} y={y} width={pw * 0.16} height={h} fill="#FFFFFF" fillOpacity={i % 2 ? 0.05 : 0.22} />);
      }
      return <g data-element-shape={kind}>{out}</g>;
    }
    case 'geometric-laser-screen': {
      const step = Math.max(11, Math.min(w, h) / 7);
      const lines: ReactNode[] = [];
      for (let d = -h; d < w + h; d += step) {
        lines.push(<line key={`a${d}`} x1={x + d} y1={y} x2={x + d + h} y2={y + h} stroke={c} strokeWidth={3} />);
        lines.push(<line key={`b${d}`} x1={x + d} y1={y} x2={x + d - h} y2={y + h} stroke={c} strokeWidth={3} />);
      }
      const clipId = `geo-${Math.round(x)}-${Math.round(y)}-${Math.round(w)}`;
      return (
        <g data-element-shape={kind}>
          <clipPath id={clipId}><rect x={x} y={y} width={w} height={h} /></clipPath>
          <g clipPath={`url(#${clipId})`}>{lines}</g>
          <rect x={x} y={y} width={w} height={h} fill="none" stroke={INK} strokeWidth={2.2} />
        </g>
      );
    }
    case 'car-silhouette': {
      const body = `M ${x + w * 0.06} ${y + h * 0.92} L ${x + w * 0.06} ${y + h * 0.58}
        Q ${x + w * 0.07} ${y + h * 0.44} ${x + w * 0.20} ${y + h * 0.40}
        L ${x + w * 0.30} ${y + h * 0.16} Q ${x + w * 0.34} ${y + h * 0.07} ${x + w * 0.46} ${y + h * 0.06}
        L ${x + w * 0.58} ${y + h * 0.06} Q ${x + w * 0.70} ${y + h * 0.07} ${x + w * 0.75} ${y + h * 0.16}
        L ${x + w * 0.86} ${y + h * 0.40} Q ${x + w * 0.95} ${y + h * 0.46} ${x + w * 0.95} ${y + h * 0.60}
        L ${x + w * 0.95} ${y + h * 0.92} Z`;
      return (
        <g data-element-shape={kind}>
          <ellipse cx={x + w / 2} cy={y + h * 0.97} rx={w * 0.46} ry={h * 0.045} fill="#241E16" fillOpacity={0.18} />
          <path d={body} fill="#F7F7F5" stroke="#6E7278" strokeWidth={1.8} />
          <path d={`M ${x + w * 0.34} ${y + h * 0.38} L ${x + w * 0.42} ${y + h * 0.15} L ${x + w * 0.60} ${y + h * 0.15} L ${x + w * 0.69} ${y + h * 0.38} Z`}
            fill="#B9CBD2" stroke="#6E7278" strokeWidth={1.2} />
          <line x1={x + w * 0.515} y1={y + h * 0.15} x2={x + w * 0.515} y2={y + h * 0.38} stroke="#6E7278" strokeWidth={1.2} />
          <rect x={x + w * 0.10} y={y + h * 0.52} width={w * 0.17} height={h * 0.09} rx={h * 0.04} fill="#D8DEE2" stroke="#6E7278" />
          <rect x={x + w * 0.75} y={y + h * 0.52} width={w * 0.17} height={h * 0.09} rx={h * 0.04} fill="#D8DEE2" stroke="#6E7278" />
          <rect x={x + w * 0.34} y={y + h * 0.66} width={w * 0.34} height={h * 0.13} rx={h * 0.05} fill="none" stroke="#6E7278" strokeWidth={1.4} />
          {[0.17, 0.84].map((t, i) => (
            <g key={i}>
              <rect x={x + w * t - w * 0.055} y={y + h * 0.80} width={w * 0.11} height={h * 0.17} rx={w * 0.03} fill="#2E3238" />
              <circle cx={x + w * t} cy={y + h * 0.885} r={w * 0.028} fill="#9AA0A6" />
            </g>
          ))}
          <rect x={x + w * 0.03} y={y + h * 0.44} width={w * 0.07} height={h * 0.07} rx={h * 0.03} fill="#E8E8E6" stroke="#6E7278" />
          <rect x={x + w * 0.91} y={y + h * 0.44} width={w * 0.07} height={h * 0.07} rx={h * 0.03} fill="#E8E8E6" stroke="#6E7278" />
        </g>
      );
    }
    case 'scale-figure': {
      const cx = x + w / 2;
      const headR = Math.min(w * 0.30, h * 0.075);
      return (
        <g data-element-shape={kind} fill="#4A4A48" fillOpacity={0.88}>
          <ellipse cx={cx} cy={y + h * 0.99} rx={w * 0.42} ry={h * 0.018} fill="#241E16" fillOpacity={0.2} />
          <circle cx={cx} cy={y + headR + 1} r={headR} />
          <path d={`M ${cx - w * 0.20} ${y + h * 0.20} Q ${cx} ${y + h * 0.15} ${cx + w * 0.20} ${y + h * 0.20}
            L ${cx + w * 0.15} ${y + h * 0.52} L ${cx + w * 0.17} ${y + h * 0.97} L ${cx + w * 0.04} ${y + h * 0.97}
            L ${cx} ${y + h * 0.60} L ${cx - w * 0.04} ${y + h * 0.97} L ${cx - w * 0.17} ${y + h * 0.97}
            L ${cx - w * 0.15} ${y + h * 0.52} Z`} />
          <path d={`M ${cx - w * 0.20} ${y + h * 0.21} L ${cx - w * 0.34} ${y + h * 0.50} L ${cx - w * 0.24} ${y + h * 0.53} L ${cx - w * 0.13} ${y + h * 0.30} Z`} />
          <path d={`M ${cx + w * 0.20} ${y + h * 0.21} L ${cx + w * 0.34} ${y + h * 0.50} L ${cx + w * 0.24} ${y + h * 0.53} L ${cx + w * 0.13} ${y + h * 0.30} Z`} />
        </g>
      );
    }
    default:
      return null;
  }
}
