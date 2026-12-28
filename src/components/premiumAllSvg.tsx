/**
 * Premium for every element (v17.77, Zeeshan: "DO FOR ALL ELEMENTS ALL
 * AT ONCE"). Shared premium engine layered over each kind's own true-depth
 * drawing — never a flat filter and never a backing panel: every premium
 * mark is an edge, frame, cap, sill, shadow or hardware detail, so jaali /
 * railing / gate / louver holes stay genuinely see-through.
 *
 * Treatment is category-aware (openings get architrave + sill, panels get
 * shadow-gap + bead + fixings, railings/gates get caps + posts + hardware,
 * roof/parapet get coping, lights get glow + fixture bead, planting gets
 * contact shadow + rim light) and driven by the element's own colours:
 * main = body, secondary = reveal/glass, accent = trim/hardware.
 * Premium Off renders none of this — the old look, pixel for pixel.
 */
import { ELEMENT_CATEGORY_BY_KIND, type FacadeElement } from '../lib/elements';
import { premiumClassOf, type PremiumClass } from '../lib/premiumLook';
import { elementDepthOn, readStoredDepth2D } from '../lib/depth2d';

export type { PremiumClass };
export function premiumClass(kind: string): PremiumClass {
  return premiumClassOf(kind, ELEMENT_CATEGORY_BY_KIND[kind as keyof typeof ELEMENT_CATEGORY_BY_KIND]);
}

function shade(hex: string, f: number): string {
  const n = parseInt((hex || '').replace('#', ''), 16);
  if (Number.isNaN(n) || (hex || '').replace('#', '').length !== 6) return hex || '#8A7A68';
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return '#' + [c(n >> 16), c((n >> 8) & 255), c(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join('');
}
const mix = (a: string, b: string, t: number) => {
  const pa = parseInt(a.replace('#', ''), 16), pb = parseInt(b.replace('#', ''), 16);
  if (Number.isNaN(pa) || Number.isNaN(pb)) return a;
  const c = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return '#' + [c(16), c(8), c(0)].map((v) => v.toString(16).padStart(2, '0')).join('');
};

export interface PremiumOverlayProps {
  el: Pick<FacadeElement, 'kind' | 'color' | 'secondaryColor' | 'accentColor' | 'depthOverride'>;
  x: number; y: number; width: number; height: number; pxPerInch: number;
  color?: string;
}

/** Premium depth/material layer for one element. Edge-only geometry. */
export function PremiumElementOverlay({ el, x, y, width: w, height: h, pxPerInch, color }: PremiumOverlayProps) {
  if (w < 6 || h < 6) return null;
  const cls = premiumClass(el.kind);
  const body = color || el.color || '#E8DFCE';
  const reveal = el.secondaryColor || '#2A3440';
  const trim = el.accentColor || '#B5895E';
  const stone = mix(body, '#F6F0E2', 0.55);
  const stoneLight = shade(stone, 1.1);
  const gap = mix(reveal, '#14100C', 0.35);
  const u = Math.max(0.7, Math.min(3.2, pxPerInch * 1.1)); // ~1.1in unit
  const depthOn = elementDepthOn(readStoredDepth2D(), el.depthOverride);
  const arch = (Math.min(w, h) * 0.055 + u * 1.6) * (depthOn ? 1 : 0.45); // flat premium relief when Depth Off
  const glassy = /glass|glazing|window|slider|skylight|solar/.test(el.kind) || cls === 'opening';
  const openwork = /jaali|railing|gate|grille|grill|louver|mesh|perforated|screen|baluster|picket|chain|wire|rope|bars|fin|slat/.test(el.kind);

  const frame = (inset: number, stroke: string, sw: number, opacity = 1) => (
    <rect x={x + inset} y={y + inset} width={Math.max(1, w - inset * 2)} height={Math.max(1, h - inset * 2)}
      fill="none" stroke={stroke} strokeWidth={sw} strokeOpacity={opacity} pointerEvents="none" />
  );

  return (
    <g data-premium-element={el.kind} data-premium-class={cls} pointerEvents="none">
      {/* cast + contact shadow — Depth On only; Depth Off stays flat */}
      {depthOn && (<>
      <rect x={x + u * 1.4} y={y + h - u * 0.4} width={w} height={u * 2.2} fill="#1A140E" opacity={0.16} />
      <rect x={x + w - u * 0.3} y={y + u * 1.2} width={u * 1.7} height={h - u} fill="#1A140E" opacity={0.1} />
      <ellipse cx={x + w / 2} cy={y + h + u * 0.7} rx={w * 0.52} ry={Math.max(1.2, u * 1.1)} fill="#1A140E" opacity={cls === 'plant' || cls === 'foreground' ? 0.2 : 0.12} />
      </>)}

      {cls === 'plant' ? (
        <>
          {/* rim light + layered canopy depth, no frame over foliage */}
          <path d={`M ${x + w * 0.12} ${y + h * 0.42} Q ${x + w * 0.5} ${y - h * 0.04} ${x + w * 0.88} ${y + h * 0.4}`}
            fill="none" stroke="#FFF6D8" strokeWidth={u * 1.1} strokeOpacity={0.55} strokeLinecap="round" />
          <path d={`M ${x + w * 0.2} ${y + h * 0.62} Q ${x + w * 0.52} ${y + h * 0.3} ${x + w * 0.82} ${y + h * 0.6}`}
            fill="none" stroke="#10240F" strokeWidth={u} strokeOpacity={0.28} strokeLinecap="round" />
          {/* planter lip only on actual planters — never across a tree */}
          {/planter|garden-bed|tulsi/.test(el.kind) && (<>
          <rect x={x + w * 0.08} y={y + h - u * 3.4} width={w * 0.84} height={u * 1.5} fill={stoneLight} opacity={0.9} />
          <rect x={x + w * 0.08} y={y + h - u * 1.9} width={w * 0.84} height={u * 0.55} fill={trim} opacity={0.85} />
          </>)}
        </>
      ) : cls === 'light' ? (
        <>
          {depthOn && <ellipse cx={x + w / 2} cy={y + h / 2} rx={w * 0.85} ry={h * 0.85} fill={el.secondaryColor || '#FFD98A'} opacity={0.2} />}
          {depthOn && <ellipse cx={x + w / 2} cy={y + h / 2} rx={w * 0.45} ry={h * 0.45} fill="#FFF3D6" opacity={0.3} />}
          {frame(u * 0.4, trim, u * 0.8, 0.95)}
          <circle cx={x + w / 2} cy={y + h / 2} r={Math.max(1.4, Math.min(w, h) * 0.13)} fill="#FFF8E6" stroke={trim} strokeWidth={u * 0.5} />
        </>
      ) : (
        <>
          {/* stepped architrave: outer stone step -> shadow gap -> bronze bead.
              Strokes only, centred on the element edge, interior untouched. */}
          {(cls === 'opening' || cls === 'door' || cls === 'panel') && !openwork ? (<>
          {frame(-arch * 0.55, stone, arch * 0.85)}
          {frame(-arch * 0.12, gap, Math.max(0.8, u * 0.75), 0.9)}
          {frame(arch * 0.32, trim, Math.max(0.7, u * 0.6), 0.95)}
          {frame(arch * 0.62, stoneLight, Math.max(0.6, u * 0.45), 0.8)}
          </>) : frame(arch * 0.2, trim, Math.max(0.7, u * 0.6), 0.8)}
          {/* side returns: lit left jamb, shaded right jamb = recess depth */}
          <rect x={x} y={y} width={Math.max(1, arch * 0.5)} height={h} fill="#FFFFFF" opacity={0.16} />
          <rect x={x + w - Math.max(1, arch * 0.65)} y={y} width={Math.max(1, arch * 0.65)} height={h} fill="#14100C" opacity={0.2} />
          {/* top light + bottom AO */}
          <rect x={x} y={y} width={w} height={Math.max(1, u * 0.9)} fill="#FFFFFF" opacity={0.28} />
          <rect x={x} y={y + h - Math.max(1, u * 1.3)} width={w} height={Math.max(1, u * 1.3)} fill="#14100C" opacity={0.18} />

          {/* projecting cap / coping / lintel */}
          {(cls === 'opening' || cls === 'door' || cls === 'structural') && (
            <>
              <rect x={x - arch * 0.85} y={y - arch * 1.05} width={w + arch * 1.7} height={arch * 0.72} fill={stone} />
              <rect x={x - arch * 0.85} y={y - arch * 1.05} width={w + arch * 1.7} height={Math.max(0.8, u * 0.55)} fill="#FFFFFF" opacity={0.5} />
              <rect x={x - arch * 0.85} y={y - arch * 0.4} width={w + arch * 1.7} height={Math.max(0.8, u * 0.6)} fill={gap} opacity={0.55} />
            </>
          )}
          {/* projecting sill / plinth with drip groove */}
          {(cls === 'opening' || cls === 'balcony' || cls === 'foreground') && (
            <>
              <rect x={x - arch * 0.8} y={y + h - u * 0.2} width={w + arch * 1.6} height={arch * 0.62} fill={stone} />
              <rect x={x - arch * 0.8} y={y + h + arch * 0.42 - u * 0.2} width={w + arch * 1.6} height={Math.max(0.7, u * 0.5)} fill={trim} opacity={0.9} />
            </>
          )}
          {/* interior-depth glass sheen (glazed kinds only, translucent) */}
          {glassy && !openwork && (
            <>
              <polygon points={`${x + w * 0.1},${y + h} ${x + w * 0.42},${y} ${x + w * 0.62},${y} ${x + w * 0.3},${y + h}`}
                fill="#FFFFFF" opacity={0.13} />
              <polygon points={`${x + w * 0.66},${y + h} ${x + w * 0.86},${y} ${x + w * 0.94},${y} ${x + w * 0.74},${y + h}`}
                fill="#FFFFFF" opacity={0.09} />
              <rect x={x + arch} y={y + arch} width={Math.max(1, w - arch * 2)} height={Math.max(1, h * 0.16)} fill={reveal} opacity={0.14} />
            </>
          )}
          {/* hardware: hinges/handle for doors & gates, fixings for panels */}
          {(cls === 'door' || cls === 'gate') && (
            <>
              {[0.22, 0.78].map((f) => (
                <rect key={f} x={x + u * 0.6} y={y + h * f} width={Math.max(1.6, u * 1.7)} height={Math.max(2.4, h * 0.055)} fill={trim} stroke={gap} strokeWidth={0.5} />
              ))}
              <rect x={x + w - Math.max(4, w * 0.09)} y={y + h * 0.46} width={Math.max(2.2, u * 1.5)} height={Math.max(6, h * 0.14)} rx={u} fill={trim} stroke={gap} strokeWidth={0.6} />
              <circle cx={x + w - Math.max(4, w * 0.09) + Math.max(1.1, u * 0.75)} cy={y + h * 0.46 + Math.max(3, h * 0.07)} r={Math.max(1.1, u * 0.7)} fill="#FFF3D6" />
            </>
          )}
          {cls === 'panel' && (
            <>
              {[[0.06, 0.08], [0.94, 0.08], [0.06, 0.92], [0.94, 0.92]].map(([fx, fy], i) => (
                <circle key={i} cx={x + w * fx} cy={y + h * fy} r={Math.max(1, u * 0.75)} fill={trim} stroke={gap} strokeWidth={0.5} />
              ))}
              {/* material richness: fine diagonal grain light, edge-only bands */}
              <rect x={x + arch * 0.9} y={y + arch * 0.9} width={Math.max(1, w - arch * 1.8)} height={Math.max(0.8, u * 0.5)} fill="#FFFFFF" opacity={0.35} />
            </>
          )}
          {(cls === 'railing' || cls === 'balcony') && (
            <>
              {/* handrail cap highlight + shoe shadow */}
              <rect x={x - u * 0.6} y={y - u * 0.4} width={w + u * 1.2} height={Math.max(1.4, u * 1.5)} fill={trim} opacity={0.92} />
              <rect x={x - u * 0.6} y={y - u * 0.4} width={w + u * 1.2} height={Math.max(0.7, u * 0.5)} fill="#FFFFFF" opacity={0.55} />
              <rect x={x} y={y + h - Math.max(1.4, u * 1.6)} width={w} height={Math.max(1.4, u * 1.6)} fill={gap} opacity={0.5} />
            </>
          )}
          {cls === 'roof' && (
            <rect x={x - arch * 0.4} y={y + h - arch * 0.55} width={w + arch * 0.8} height={Math.max(1, u)} fill={gap} opacity={0.45} />
          )}
        </>
      )}
    </g>
  );
}
