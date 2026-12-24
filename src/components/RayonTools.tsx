/**
 * Rayon-style tools for Facade Studio Pro:
 *  - Layers panel (WALL / OPENINGS / ELEMENTS / TEXT) with eye + lock toggles
 *  - Measure tool toggle + live feet-inches readout
 */
import { Eye, EyeOff, Lock, LockOpen, Ruler } from 'lucide-react';
import { FacadeElement } from '../lib/elements';
import { LAYERS, LayerId, getElementLayer } from '../lib/layers';
import { formatInches } from '../lib/elevation';

interface RayonToolsProps {
  elements: FacadeElement[];
  hiddenLayers: LayerId[];
  lockedLayers: LayerId[];
  onToggleHidden: (id: LayerId) => void;
  onToggleLocked: (id: LayerId) => void;
  measureMode: boolean;
  onToggleMeasure: () => void;
  measurePoints: Array<{ x: number; y: number }>;
  onClearMeasure: () => void;
  /** Render without the outer card chrome (embedded inside an accordion section). */
  bare?: boolean;
}

export function RayonTools({
  elements,
  hiddenLayers,
  lockedLayers,
  onToggleHidden,
  onToggleLocked,
  measureMode,
  onToggleMeasure,
  measurePoints,
  onClearMeasure,
  bare = false,
}: RayonToolsProps) {
  const measureDistance =
    measurePoints.length === 2
      ? Math.round(
          Math.hypot(
            measurePoints[1].x - measurePoints[0].x,
            measurePoints[1].y - measurePoints[0].y
          )
        )
      : null;

  return (
    <div className={bare ? '' : 'bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden'}>
      {/* Layers */}
      <div className={bare ? 'pb-3 border-b border-slate-200' : 'px-4 py-3 border-b border-slate-200'}>
        <h3 className="fs-section-heading">Layers</h3>
        <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
          Hide or lock a layer. Hidden layers are not drawn; locked layers
          cannot be moved or edited.
        </p>
      </div>
      <ul className="divide-y divide-slate-100">
        {LAYERS.map((layer) => {
          const count =
            layer.id === 'wall' || layer.id === 'text'
              ? null
              : elements.filter((el) => getElementLayer(el.kind) === layer.id).length;
          const hidden = hiddenLayers.includes(layer.id);
          const locked = lockedLayers.includes(layer.id);
          return (
            <li key={layer.id} className={`flex items-center gap-2 py-2 ${bare ? '' : 'px-4'}`}>
              <span
                className={`inline-block w-2.5 h-2.5 rounded-sm shrink-0 ${
                  hidden ? 'bg-slate-300' : 'bg-[#1D4ED8]'
                }`}
                aria-hidden="true"
              />
              <span className="flex-1 min-w-0">
                <span className="block text-xs font-semibold text-slate-900 leading-tight">
                  {layer.label}
                  {count !== null && (
                    <span className="ml-1.5 font-normal text-slate-500">
                      {count} {count === 1 ? 'element' : 'elements'}
                    </span>
                  )}
                </span>
                <span className="block text-[11px] text-slate-500 leading-tight truncate">
                  {layer.description}
                </span>
              </span>
              <button
                type="button"
                onClick={() => onToggleHidden(layer.id)}
                aria-label={`${hidden ? 'Show' : 'Hide'} ${layer.label} layer`}
                title={hidden ? `Show ${layer.label}` : `Hide ${layer.label}`}
                className="h-7 w-7 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
              >
                {hidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => onToggleLocked(layer.id)}
                aria-label={`${locked ? 'Unlock' : 'Lock'} ${layer.label} layer`}
                title={locked ? `Unlock ${layer.label}` : `Lock ${layer.label}`}
                className="h-7 w-7 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
              >
                {locked ? <Lock className="w-4 h-4" /> : <LockOpen className="w-4 h-4" />}
              </button>
            </li>
          );
        })}
      </ul>

      {/* Measure tool */}
      <div className={bare ? 'py-3 border-t border-slate-200' : 'px-4 py-3 border-t border-slate-200'}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="fs-section-heading">Measure</h3>
          <button
            type="button"
            onClick={onToggleMeasure}
            aria-pressed={measureMode}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
              measureMode
                ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" aria-hidden="true" />
            {measureMode ? 'Measuring…' : 'Measure'}
          </button>
        </div>
        <p className="mt-1.5 text-[11px] leading-snug text-slate-500">
          {measureMode
            ? 'Click two points on the elevation (empty canvas areas).'
            : 'Turn on Measure, then click two points for a feet-inches distance.'}
        </p>
        {measurePoints.length > 0 && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-md bg-slate-50 border border-slate-200 px-2.5 py-2">
            <span className="font-mono tabular-nums text-xs text-slate-800">
              {measureDistance !== null
                ? `Distance ${formatInches(measureDistance)}`
                : `Point 1 ${formatInches(measurePoints[0].x)}, ${formatInches(measurePoints[0].y)} — click point 2`}
            </span>
            <button
              type="button"
              onClick={onClearMeasure}
              className="text-xs font-medium text-[#1D4ED8] hover:underline shrink-0"
            >
              Clear
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
