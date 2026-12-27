/**
 * Parametric 2D detail overlay for dynamic-block properties (v17.70).
 * Renders ONLY when the user has set a dynamic parameter/state/array, so
 * untouched presets look exactly as before. Density lines, openness wash,
 * lit glow, visibility-state treatments and array repeats are drawn from
 * the same values the Inspector sliders and blue grips edit.
 */
import type { FacadeElement } from '../lib/elements';
import {
  clampDynamicArray,
  getDynamicParams,
  getDynamicState,
  getDynamicStates,
  getDynamicValue,
  isDynamicSet,
} from '../lib/dynamicProps';

export function DynamicOverlay({
  el, x, y, width, height,
}: {
  el: FacadeElement;
  x: number;
  y: number;
  width: number;
  height: number;
}) {
  if (width < 8 || height < 8) return null;
  const params = getDynamicParams(el.kind);
  const densityDef = params.find((d) => d.id === 'density');
  const openDef = params.find((d) => d.id === 'openness');
  const litDef = params.find((d) => d.id === 'lit');
  const detailDef = params.find((d) => d.id === 'detail');
  const state = getDynamicState(el);
  const stateIsDefault = state === getDynamicStates(el.kind)[0];
  const array = clampDynamicArray(el.dynamicArray ?? 1);

  const bossRealGeometry = ['x-beam-wall-washer','voronoi-cnc-jali','circle-cutout-pilaster','slotted-ladder-pier','niche-bar-parapet','t-post-glass-rail','scalloped-twin-arch-fascia','checkered-ramp-steps'].includes(el.kind);
  const showDensity = !bossRealGeometry && densityDef !== undefined && isDynamicSet(el, densityDef);
  const openness = openDef && isDynamicSet(el, openDef) ? getDynamicValue(el, openDef) : 0;
  const lit = litDef && isDynamicSet(el, litDef) ? getDynamicValue(el, litDef) : 0;
  const detail = detailDef && isDynamicSet(el, detailDef) ? getDynamicValue(el, detailDef) : -1;

  if (!showDensity && openness <= 0 && lit <= 0 && detail < 0 && stateIsDefault && array <= 1) {
    return null;
  }

  const density = showDensity && densityDef ? getDynamicValue(el, densityDef) : 0;
  const lines: number[] = [];
  if (density > 1) {
    const n = Math.min(24, density);
    for (let i = 1; i < n; i++) lines.push(x + (width * i) / n);
  }
  const glow = Math.max(lit, state === 'Lit' ? 70 : 0);
  const openAmt = Math.max(openness, state === 'Open' || state === 'Open screen' ? 55 : 0);

  return (
    <g pointerEvents="none" data-dynamic-overlay="true" data-dynamic-state={state}>
      {/* Array repeats: offset outline copies to the right */}
      {array > 1 && Array.from({ length: array - 1 }, (_, i) => (
        <rect key={`arr-${i}`}
          x={x + (i + 1) * (width + Math.max(6, width * 0.08))} y={y}
          width={width} height={height} fill="#1D4ED8" fillOpacity={0.05}
          stroke="#1D4ED8" strokeWidth={1} strokeDasharray="5 3" />
      ))}
      {/* Density / count lines */}
      {lines.map((lx, i) => (
        <line key={`den-${i}`} x1={lx} y1={y + 1.5} x2={lx} y2={y + height - 1.5}
          stroke="#2B2620" strokeOpacity={0.38} strokeWidth={1.1} />
      ))}
      {/* Openness: pale see-through wash + swing diagonal */}
      {openAmt > 0 && (
        <>
          <rect x={x} y={y} width={width} height={height}
            fill="#FFFFFF" fillOpacity={0.12 + (openAmt / 100) * 0.4} />
          <line x1={x} y1={y + height} x2={x + width * (0.35 + (openAmt / 100) * 0.6)} y2={y}
            stroke="#1D4ED8" strokeOpacity={0.55} strokeWidth={1.2} strokeDasharray="4 2.5" />
        </>
      )}
      {/* Curtains state: soft vertical stripes */}
      {state === 'Curtains' && Array.from({ length: 7 }, (_, i) => (
        <rect key={`cur-${i}`} x={x + (width * i) / 7} y={y}
          width={width / 14} height={height} fill="#FFFFFF" fillOpacity={0.4} />
      ))}
      {/* Planted / Full: foliage dots along the base */}
      {(state === 'Planted' || state === 'Full') &&
        Array.from({ length: Math.max(3, Math.round(width / 16)) }).map((_, i, arr) => (
          <circle key={`pl-${i}`}
            cx={x + (width * (i + 0.5)) / arr.length} cy={y + height - 5}
            r={Math.min(7, Math.max(3, width / arr.length / 2.4))}
            fill="#4A7C59" fillOpacity={0.75} />
        ))}
      {state === 'Trimmed' && (
        <rect x={x} y={y + height * 0.55} width={width} height={height * 0.45}
          fill="#FFFFFF" fillOpacity={0.35} />
      )}
      {/* Detail / fullness: stipple rows */}
      {detail > 0 && Array.from({ length: Math.round(detail / 20) }, (_, r) => (
        <line key={`det-${r}`} x1={x + 2} x2={x + width - 2}
          y1={y + (height * (r + 1)) / (Math.round(detail / 20) + 1)}
          y2={y + (height * (r + 1)) / (Math.round(detail / 20) + 1)}
          stroke="#2B2620" strokeOpacity={0.22} strokeWidth={1} strokeDasharray="2 3" />
      ))}
      {/* Lit glow */}
      {glow > 0 && (
        <>
          <rect x={x - 3} y={y - 3} width={width + 6} height={height + 6}
            fill="#FFC857" fillOpacity={(glow / 100) * 0.3} rx={4} />
          <circle cx={x + width / 2} cy={y + height / 2}
            r={Math.min(width, height) * 0.3} fill="#FFE3A3" fillOpacity={(glow / 100) * 0.65} />
        </>
      )}
      {state === 'Unlit' && (
        <rect x={x} y={y} width={width} height={height} fill="#2B2620" fillOpacity={0.28} />
      )}
      {state === 'Accent' && (
        <rect x={x - 1.5} y={y - 1.5} width={width + 3} height={height + 3}
          fill="none" stroke="#D97706" strokeWidth={2.2} />
      )}
      {state === 'Minimal' && (
        <rect x={x} y={y} width={width} height={height} fill="#FFFFFF" fillOpacity={0.45} />
      )}
    </g>
  );
}
