/**
 * Recess-box system (v17.6, Zeeshan Ref-1 pins): a 2D elevation reads 3D
 * when you can see the BACK through layered planes — front opening frame,
 * side returns in shade, ceiling soffit underside, balcony floor, dark
 * recessed back wall (the element itself, inset), glass railing in front
 * (balconies) / diagonal reflection (glass), soft contact shadow below.
 * Depth is the element's recessDepthInches (0–72"); the same value drives
 * the 3D recess box in ThreeDPreview and the BOQ recess line, so
 * 2D = 3D = BOQ from one schema field.
 */
import type { ReactNode } from 'react';
import {
  clampRecessDepthInches,
  getDefaultRecessDepthInches,
  supportsRecessKind,
  type ElementKind,
} from '../lib/elements';

export interface RecessInset { ix: number; iyTop: number; iyBot: number; depth: number }

/** Pixel inset of the back plane for a given recess depth. */
export function recessInset(
  kind: ElementKind,
  width: number,
  height: number,
  pxPerInch: number,
  recessDepthInches?: number,
): RecessInset | null {
  if (!supportsRecessKind(kind)) return null;
  const depth = clampRecessDepthInches(
    recessDepthInches ?? getDefaultRecessDepthInches(kind),
  );
  if (depth <= 0 || width < 18 || height < 18) return null;
  // Perspective-ish: deeper recess = smaller back plane. Cap so the back
  // element stays readable (Ref-1: back wall clearly visible, not a slit).
  const t = Math.min(1, depth / 60);
  const ix = Math.min(width * 0.16, Math.max(3, depth * pxPerInch * 0.30));
  const iyTop = Math.min(height * 0.15, Math.max(3, depth * pxPerInch * 0.34));
  const iyBot = Math.min(height * 0.10, Math.max(2, depth * pxPerInch * 0.20));
  void t;
  return { ix, iyTop, iyBot, depth };
}

const INK = '#3A352E';

/**
 * Frame around an already-inset back-plane element. Children must be drawn
 * at (x+ix, y+iyTop, w-2ix, h-iyTop-iyBot) — use recessInset() to compute.
 */
export function RecessBoxFrame({
  kind, x, y, width: w, height: h, pxPerInch, recessDepthInches, children,
}: {
  kind: ElementKind; x: number; y: number; width: number; height: number;
  pxPerInch: number; recessDepthInches?: number; children: ReactNode;
}) {
  const ins = recessInset(kind, w, h, pxPerInch, recessDepthInches);
  if (!ins) return <>{children}</>;
  const { ix, iyTop, iyBot, depth } = ins;
  const bx = x + ix, by = y + iyTop, bw = w - ix * 2, bh = h - iyTop - iyBot;
  const k = String(kind);
  const isBalcony = /balcony|loggia/.test(k) && !/slider/.test(k);
  const isGlass = /window|glazing|glass|slider|french/.test(k);
  const shade = Math.min(0.42, 0.18 + depth / 220);
  const railH = Math.min(h * 0.34, Math.max(14, 42 * pxPerInch));
  return (
    <g data-recess-box={kind} data-recess-depth={depth}>
      {/* soft layered contact shadow under the recess / slab edge */}
      <rect x={x + ix * 0.5} y={y + h - 1} width={w - ix} height={Math.max(3, h * 0.045)}
        fill="#241E16" fillOpacity={0.20} />
      <rect x={x + ix} y={y + h + Math.max(2, h * 0.03)} width={w - ix * 2}
        height={Math.max(2, h * 0.03)} fill="#241E16" fillOpacity={0.12} />
      {/* dark recessed back wall behind the element */}
      <rect x={bx - 1} y={by - 1} width={bw + 2} height={bh + 2} fill="#2E2A24" />
      {/* ceiling soffit underside (pin 1: floating plane read) */}
      <polygon points={`${x},${y} ${x + w},${y} ${bx + bw},${by} ${bx},${by}`}
        fill="#8A6A48" stroke={INK} strokeWidth={0.9} />
      {Array.from({ length: 7 }, (_, i) => {
        const t = (i + 1) / 8;
        return (
          <line key={`sg${i}`} x1={x + w * t} y1={y} x2={bx + bw * t} y2={by}
            stroke="#5E4630" strokeWidth={0.7} strokeOpacity={0.6} />
        );
      })}
      <polygon points={`${x},${y} ${x + w},${y} ${bx + bw},${by} ${bx},${by}`}
        fill="#241E16" fillOpacity={shade * 0.55} />
      {/* side returns in shade (pin 2: see the back) */}
      <polygon points={`${x},${y} ${bx},${by} ${bx},${by + bh} ${x},${y + h}`}
        fill="#CFC2AA" stroke={INK} strokeWidth={0.9} />
      <polygon points={`${x},${y} ${bx},${by} ${bx},${by + bh} ${x},${y + h}`}
        fill="#241E16" fillOpacity={shade * 0.45} />
      <polygon points={`${x + w},${y} ${bx + bw},${by} ${bx + bw},${by + bh} ${x + w},${y + h}`}
        fill="#B7A98E" stroke={INK} strokeWidth={0.9} />
      <polygon points={`${x + w},${y} ${bx + bw},${by} ${bx + bw},${by + bh} ${x + w},${y + h}`}
        fill="#241E16" fillOpacity={shade} />
      {/* balcony floor / sill plane */}
      <polygon points={`${x},${y + h} ${x + w},${y + h} ${bx + bw},${by + bh} ${bx},${by + bh}`}
        fill="#A99B80" stroke={INK} strokeWidth={0.9} />
      {Array.from({ length: 5 }, (_, i) => {
        const t = (i + 1) / 6;
        return (
          <line key={`fl${i}`} x1={x + w * t} y1={y + h} x2={bx + bw * t} y2={by + bh}
            stroke="#6E604A" strokeWidth={0.6} strokeOpacity={0.55} />
        );
      })}
      {/* back-plane element (window / door / slider on the back wall) */}
      {children}
      {/* inner shadow seam where back wall meets returns */}
      <rect x={bx} y={by} width={bw} height={bh} fill="none"
        stroke="#14110D" strokeOpacity={0.55} strokeWidth={1.4} />
      {/* front plane: glass railing for balconies, diagonal reflection for glass */}
      {isBalcony && (
        <g data-recess-front-railing="true">
          <rect x={x + 2} y={y + h - railH} width={w - 4} height={railH - 3}
            fill="#C9D8DA" fillOpacity={0.30} stroke={INK} strokeWidth={1} />
          <polygon
            points={`${x + w * 0.10},${y + h - railH} ${x + w * 0.34},${y + h - railH} ${x + w * 0.18},${y + h - 3} ${x + 2},${y + h - 3}`}
            fill="#FFFFFF" fillOpacity={0.30} />
          <rect x={x} y={y + h - railH - 2.5} width={w} height={3.2} fill="#383C42" />
          <rect x={x} y={y + h - 3.5} width={w} height={3.5} fill="#50545A" />
          {[0.25, 0.5, 0.75].map((t) => (
            <line key={t} x1={x + w * t} y1={y + h - railH} x2={x + w * t} y2={y + h - 3}
              stroke={INK} strokeWidth={0.8} strokeOpacity={0.6} />
          ))}
        </g>
      )}
      {isGlass && !isBalcony && (
        <g pointerEvents="none">
          <polygon
            points={`${bx + bw * 0.08},${by} ${bx + bw * 0.38},${by} ${bx + bw * 0.16},${by + bh} ${bx},${by + bh}`}
            fill="#FFFFFF" fillOpacity={0.20} />
          <polygon
            points={`${bx + bw * 0.46},${by} ${bx + bw * 0.56},${by} ${bx + bw * 0.34},${by + bh} ${bx + bw * 0.26},${by + bh}`}
            fill="#FFFFFF" fillOpacity={0.11} />
        </g>
      )}
      {/* front opening frame — crisp edge nearest the viewer */}
      <rect x={x} y={y} width={w} height={h} fill="none"
        stroke={INK} strokeWidth={1.7} />
      <line x1={x} y1={y + 1} x2={x + w} y2={y + 1}
        stroke="#FFFFFF" strokeOpacity={0.65} strokeWidth={1.1} />
    </g>
  );
}
