import React, { useMemo, useState } from 'react';
import { X, Sigma, Play, RotateCcw } from 'lucide-react';
import {
  FormulaState, resolveParams, buildFormulaSchedule, windowFamily, inr, defaultFormulaState,
} from '../lib/formulaEngine';

interface Props {
  open: boolean;
  state: FormulaState;
  windowCount: number;
  openingSqFt: number;
  onChange: (s: FormulaState) => void;
  onApply: (values: Record<string, number>) => void;
  onClose: () => void;
}

export function FormulaPanel({ open, state, windowCount, openingSqFt, onChange, onApply, onClose }: Props) {
  const [applied, setApplied] = useState('');
  const { values, errors } = useMemo(() => resolveParams(state.params), [state.params]);
  const { rows, derived } = useMemo(
    () => buildFormulaSchedule(values, windowCount, openingSqFt),
    [values, windowCount, openingSqFt]
  );
  const fam = windowFamily((values.WindowW || 0) * 12, (values.WindowH || 0) * 12);
  if (!open) return null;

  const setParam = (name: string, patch: { value?: number; formula?: string }) =>
    onChange({ ...state, params: state.params.map((p) => (p.name === name ? { ...p, ...patch } : p)) });
  const toggle = (k: 'centre' | 'equalSpacing' | 'alignSill' | 'resizeWindows') =>
    onChange({ ...state, [k]: !state[k] });

  return (
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4" role="dialog" aria-label="Formula engine">
      <div className="bg-white w-full max-w-3xl max-h-[94vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl shadow-2xl">
        <div className="sticky top-0 bg-white border-b px-4 py-3 flex items-center gap-2 z-10">
          <Sigma className="w-5 h-5 text-indigo-600" />
          <div className="flex-1 min-w-0">
            <div className="font-bold text-slate-900">Formulas — Excel + Revit logic</div>
            <div className="text-xs text-slate-500">Change once → 2D, 3D, BOQ &amp; PDF recalculate. Type <code>=PlotW-2*WallT/12</code>, IF / ROUND / MIN / MAX work.</div>
          </div>
          <button aria-label="Reset formulas" className="p-2 rounded-lg hover:bg-slate-100" onClick={() => onChange(defaultFormulaState())}><RotateCcw className="w-4 h-4" /></button>
          <button aria-label="Close formulas" className="p-2 rounded-lg hover:bg-slate-100" onClick={onClose}><X className="w-5 h-5" /></button>
        </div>

        <div className="px-4 py-3">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-500 border-b">
                <th className="py-1 pr-2">Parameter</th><th className="py-1 pr-2">Value</th>
                <th className="py-1 pr-2">Formula (optional)</th><th className="py-1">Result</th>
              </tr></thead>
              <tbody>
                {state.params.map((p) => (
                  <tr key={p.name} className="border-b border-slate-100">
                    <td className="py-1.5 pr-2 whitespace-nowrap">
                      <span className="font-mono font-semibold text-indigo-700">{p.name}</span>
                      <span className="block text-[11px] text-slate-500">{p.label} · {p.unit}</span>
                    </td>
                    <td className="py-1.5 pr-2">
                      <input aria-label={`${p.name} value`} type="number" step="any" value={p.value}
                        disabled={!!p.formula?.trim()}
                        onChange={(e) => setParam(p.name, { value: Number(e.target.value) })}
                        className="w-24 border rounded-lg px-2 py-1 disabled:bg-slate-100 disabled:text-slate-400" />
                    </td>
                    <td className="py-1.5 pr-2">
                      <input aria-label={`${p.name} formula`} type="text" value={p.formula ?? ''} placeholder="=…"
                        onChange={(e) => setParam(p.name, { formula: e.target.value })}
                        className="w-44 border rounded-lg px-2 py-1 font-mono text-xs" />
                      {errors[p.name] && <span className="block text-[11px] text-red-600">{errors[p.name]}</span>}
                    </td>
                    <td className="py-1.5 font-semibold whitespace-nowrap">{Math.round((values[p.name] ?? 0) * 100) / 100} {p.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 grid sm:grid-cols-2 gap-3 text-sm">
            <div className="border rounded-xl p-3">
              <div className="font-bold mb-2">Constraints (Revit locks)</div>
              {([
                ['resizeWindows', 'Window family drives frame / glass / curtain'],
                ['alignSill', 'Align all window sills to Sill'],
                ['equalSpacing', 'Equal spacing of windows per floor'],
                ['centre', 'Centre window group on facade'],
              ] as const).map(([k, label]) => (
                <label key={k} className="flex items-center gap-2 py-1 cursor-pointer">
                  <input type="checkbox" checked={state[k]} onChange={() => toggle(k)} className="w-4 h-4 accent-indigo-600" />{label}
                </label>
              ))}
              <div className="mt-2 text-xs text-slate-600">
                Window family: glass {Math.round(fam.glassWIn)}″×{Math.round(fam.glassHIn)}″ ({fam.glassSqFt.toFixed(1)} sqft),
                curtain {fam.curtainWIn}″ wide × {Math.round(fam.curtainDropIn)}″ drop, {fam.divisions} division(s).
              </div>
            </div>
            <div className="border rounded-xl p-3">
              <div className="font-bold mb-2">Derived (auto)</div>
              <div className="space-y-1 text-slate-700">
                <div>Total height: <b>{derived.totalHft} ft</b> · Inner width: <b>{derived.innerWft} ft</b></div>
                <div>Wall gross: <b>{derived.wallGross} sqft</b> → net: <b>{derived.wallNet} sqft</b></div>
                <div>Windows placed: <b>{windowCount}</b> · each <b>{derived.windowAreaEach} sqft</b></div>
              </div>
            </div>
          </div>

          <div className="mt-4 border rounded-xl overflow-hidden">
            <div className="bg-slate-50 px-3 py-2 font-bold text-sm">Auto schedule / BOQ (live)</div>
            <table className="w-full text-sm">
              <tbody>
                {rows.map((r) => (
                  <tr key={r.item} className="border-t border-slate-100">
                    <td className="px-3 py-2">{r.item}<span className="block font-mono text-[11px] text-slate-400">{r.formula}</span></td>
                    <td className="px-3 py-2 whitespace-nowrap">{r.qty} {r.unit}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{r.rate ? inr(r.rate) : '—'}</td>
                    <td className="px-3 py-2 font-semibold whitespace-nowrap">{r.amount ? inr(r.amount) : '—'}</td>
                  </tr>
                ))}
                <tr className="border-t bg-indigo-50 font-bold">
                  <td className="px-3 py-2" colSpan={3}>Total (incl. {values.Wastage}% wastage)</td>
                  <td className="px-3 py-2">{inr(derived.grandTotal)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <button
            className="mt-4 w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl py-3 flex items-center justify-center gap-2"
            onClick={() => { onApply(values); setApplied(`Applied ${new Date().toLocaleTimeString()} — check 2D / 3D / BOQ`); }}
          >
            <Play className="w-4 h-4" /> Apply to elevation (2D + 3D + BOQ + PDF)
          </button>
          {applied && <div className="mt-2 text-center text-sm text-emerald-700 font-medium">{applied}</div>}
          <p className="mt-2 text-[11px] text-slate-400 text-center">Undo (Ctrl+Z) reverses an apply. Rates here also update Estimate/BOQ window &amp; cladding rates.</p>
        </div>
      </div>
    </div>
  );
}
