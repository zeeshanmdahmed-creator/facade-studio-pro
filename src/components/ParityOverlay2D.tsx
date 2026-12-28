/**
 * v17.91 2D parity overlay: serves user controls that the differential
 * audit measured dead in 2D for a kind (see lib/parityNeeds) with shared
 * architectural trim geometry — projection returns, primary cap/sill,
 * secondary reveal frame, accent trim, division mullions, material
 * pattern. Only draws when the control is explicitly set (or, for
 * primary, a non-default colour), so untouched presets look as before.
 * Kinds with a bespoke response are never double-drawn.
 */
import type { FacadeElement } from '../lib/elements';
import { clampDivisions } from '../lib/elements';
import { DEFAULT_ELEMENT_COLOR, getMaterialSwatchById } from '../lib/colors';
import {
  PARITY_ACCENT_2D, PARITY_DIVISIONS_2D, PARITY_MATERIAL_2D,
  PARITY_PRIMARY_2D, PARITY_SECONDARY_2D,
} from '../lib/parityNeeds';

const BASE_STRIP_KINDS = /tree|plant|shrub|bougainvillea|car-silhouette|scale-figure/;

export function ParityOverlay2D({ el, x, y, width: w, height: h, pxPerInch }: {
  el: FacadeElement; x: number; y: number; width: number; height: number; pxPerInch: number;
}) {
  if (w < 6 || h < 6) return null;
  const kind = String(el.kind);
  const parts: React.ReactNode[] = [];
  const capH = Math.max(2.5, Math.min(9, h * 0.055));
  const sillH = Math.max(2.5, Math.min(8, h * 0.045));

  // Projection (push-pull) returns: explicit projectionInches had NO 2D
  // response for any kind. Side return + top soffit scaled by depth.
  if (el.projectionInches !== undefined && el.projectionInches > 0) {
    const d = Math.max(2, Math.min(Math.min(w, h) * 0.24, el.projectionInches * pxPerInch * 0.32));
    parts.push(
      <g key="proj" data-parity-projection="true" pointerEvents="none">
        <polygon points={`${x + w},${y} ${x + w + d},${y + d * 0.55} ${x + w + d},${y + h + d * 0.55} ${x + w},${y + h}`}
          fill="#241E16" fillOpacity={0.28} />
        <polygon points={`${x},${y + h} ${x + w},${y + h} ${x + w + d},${y + h + d * 0.55} ${x + d},${y + h + d * 0.55}`}
          fill="#241E16" fillOpacity={0.2} />
        <rect x={x + w} y={y} width={Math.max(1.2, d * 0.16)} height={h} fill={el.color} fillOpacity={0.85} />
      </g>,
    );
  }

  // Primary colour dead in 2D (depth30/ref9/hero hardcodes, plants...).
  if (PARITY_PRIMARY_2D.has(kind) && el.color &&
      el.color.toUpperCase() !== DEFAULT_ELEMENT_COLOR) {
    if (BASE_STRIP_KINDS.test(kind)) {
      parts.push(<rect key="pri-base" data-parity-primary="true" x={x + w * 0.06} y={y + h - sillH}
        width={w * 0.88} height={sillH} fill={el.color} stroke="#241E16" strokeWidth={0.6} />);
    } else {
      parts.push(
        <g key="pri" data-parity-primary="true">
          <rect x={x} y={y} width={w} height={capH} fill={el.color} stroke="#241E16" strokeWidth={0.6} />
          <rect x={x} y={y + h - sillH} width={w} height={sillH} fill={el.color} stroke="#241E16" strokeWidth={0.6} />
        </g>,
      );
    }
  }

  // Secondary (reveal/glass) explicit: inner reveal frame.
  if (PARITY_SECONDARY_2D.has(kind) && el.secondaryColor) {
    const inset = Math.max(2, Math.min(7, Math.min(w, h) * 0.045));
    parts.push(
      <g key="sec" data-parity-secondary="true" pointerEvents="none">
        <rect x={x + inset} y={y + inset} width={Math.max(2, w - inset * 2)}
          height={Math.max(2, h - inset * 2)} fill="none"
          stroke={el.secondaryColor} strokeWidth={Math.max(1.6, inset * 0.55)} />
        <rect x={x + inset} y={y + inset} width={Math.max(2, w - inset * 2)}
          height={Math.max(2, h * 0.07)} fill={el.secondaryColor} fillOpacity={0.55} />
      </g>,
    );
  }

  // Accent (trim/hardware) explicit: bottom trim + corner caps.
  if (PARITY_ACCENT_2D.has(kind) && el.accentColor) {
    const cw = Math.max(4, Math.min(16, w * 0.09));
    parts.push(
      <g key="acc" data-parity-accent="true" pointerEvents="none">
        <rect x={x} y={y + h - sillH * 0.7} width={w} height={sillH * 0.7} fill={el.accentColor} />
        <rect x={x} y={y} width={cw} height={capH} fill={el.accentColor} />
        <rect x={x + w - cw} y={y} width={cw} height={capH} fill={el.accentColor} />
      </g>,
    );
  }

  // Divisions explicit: vertical mullions/panel joints.
  if (PARITY_DIVISIONS_2D.has(kind) && el.divisions !== undefined) {
    const n = clampDivisions(el.divisions);
    if (n > 1) {
      const mw = Math.max(1.6, Math.min(5, w * 0.018));
      parts.push(
        <g key="div" data-parity-divisions="true" pointerEvents="none">
          {Array.from({ length: n - 1 }, (_, i) => (
            <rect key={i} x={x + (w * (i + 1)) / n - mw / 2} y={y + 1}
              width={mw} height={Math.max(2, h - 2)}
              fill={el.color && el.color.toUpperCase() !== DEFAULT_ELEMENT_COLOR ? el.color : '#2B2620'}
              stroke="#241E16" strokeWidth={0.5} />
          ))}
        </g>,
      );
    }
  }

  // Material finish explicit: pattern in the swatch colour/category.
  if (PARITY_MATERIAL_2D.has(kind) && el.materialFinish) {
    const sw = getMaterialSwatchById(el.materialFinish);
    if (sw) {
      const lines: React.ReactNode[] = [];
      const cat = sw.category;
      if (cat === 'Brick' || cat === 'Stone') {
        const rows = Math.max(3, Math.min(14, Math.round(h / Math.max(6, 5 * pxPerInch))));
        for (let i = 1; i < rows; i++)
          lines.push(<line key={`r${i}`} x1={x + 1} x2={x + w - 1}
            y1={y + (h * i) / rows} y2={y + (h * i) / rows}
            stroke={sw.hex} strokeOpacity={0.65} strokeWidth={1.1} />);
        const cols = Math.max(2, Math.min(10, Math.round(w / Math.max(10, 9 * pxPerInch))));
        for (let i = 1; i < cols; i++)
          lines.push(<line key={`c${i}`} x1={x + (w * i) / cols} x2={x + (w * i) / cols}
            y1={y + 1} y2={y + h - 1} stroke={sw.hex} strokeOpacity={0.4} strokeWidth={0.9} />);
      } else if (cat === 'Wood') {
        const cols = Math.max(3, Math.min(16, Math.round(w / Math.max(5, 4.5 * pxPerInch))));
        for (let i = 0; i < cols; i++)
          lines.push(<rect key={`p${i}`} x={x + (w * i) / cols} y={y}
            width={w / cols} height={h} fill={sw.hex}
            fillOpacity={i % 2 ? 0.16 : 0.3} />);
      } else if (cat === 'Glass') {
        lines.push(<polygon key="g" points={`${x + w * 0.12},${y + h} ${x + w * 0.42},${y} ${x + w * 0.62},${y} ${x + w * 0.32},${y + h}`}
          fill={sw.hex} fillOpacity={0.4} />);
      } else {
        lines.push(<rect key="wash" x={x} y={y} width={w} height={h}
          fill={sw.hex} fillOpacity={0.22} />);
        lines.push(<rect key="band" x={x} y={y + h - sillH} width={w} height={sillH}
          fill={sw.hex} fillOpacity={0.75} />);
      }
      parts.push(<g key="mat" data-parity-material={el.materialFinish} pointerEvents="none">{lines}</g>);
    }
  }

  if (!parts.length) return null;
  return <g data-parity-overlay="2d">{parts}</g>;
}
