import { Download, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  EstimateRate,
  buildEstimate,
  exportEstimateToCsv,
  formatINR,
  loadEstimateRates,
  saveEstimateRates,
} from '../lib/estimate';
import {
  ElevationModel,
  formatFeetToFeetInches,
  formatInches,
} from '../lib/elevation';
import { FacadeElement } from '../lib/elements';
import { OptionSlotId } from '../lib/storage';
import { ProjectInfo } from '../lib/projectInfo';
import { ZeeshanWordmark } from './ZeeshanWordmark';

interface EstimateModalProps {
  open: boolean;
  optionId: OptionSlotId;
  model: ElevationModel;
  elements: readonly FacadeElement[];
  projectInfo: ProjectInfo;
  onClose: () => void;
}

/**
 * Estimate with Rates: quantities from placed elements (count per kind;
 * area-based categories use computeElementAreaSqFt), Hyderabad default
 * rates editable in the UI and persisted in localStorage.
 */
export function EstimateModal({
  open,
  optionId,
  model,
  elements,
  projectInfo,
  onClose,
}: EstimateModalProps) {
  const [rates, setRates] = useState<EstimateRate[]>(() => loadEstimateRates());
  const summary = useMemo(() => buildEstimate(elements, rates), [elements, rates]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleRateChange = (categoryId: string, nextRate: number) => {
    const safe = Number.isFinite(nextRate) && nextRate >= 0 ? Math.round(nextRate) : 0;
    const next = rates.map((r) =>
      r.categoryId === categoryId ? { ...r, rate: safe } : r
    );
    setRates(next);
    saveEstimateRates(next);
  };

  const handleExportCsv = () => {
    const widthSlug = String(model.plotWidthFeet).replace('.', '_');
    const codeSlug = model.buildingCode.toLowerCase().replace('+', '');
    const optSlug = `opt-${optionId.toLowerCase()}`;
    exportEstimateToCsv(
      summary,
      `facade-studio-${codeSlug}-${widthSlug}ft-${optSlug}-estimate.csv`
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/35"
      role="dialog"
      aria-modal="true"
      aria-labelledby="estimate-modal-title"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-lg bg-white border border-slate-200 shadow-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <ZeeshanWordmark
              size="sm"
            />
            <h2 id="estimate-modal-title" className="text-base font-semibold text-slate-900 mt-2">
              Estimate with Rates
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {projectInfo.projectName ? `${projectInfo.projectName} · ` : ''}
              {projectInfo.clientName ? `Client: ${projectInfo.clientName} · ` : ''}
              Opt {optionId} · {model.buildingCode} ·{' '}
              <span className="font-mono tabular-nums">
                {formatFeetToFeetInches(model.plotWidthFeet)} W ×{' '}
                {formatInches(model.totalHeightInches)} H
              </span>{' '}
              · {summary.totalQty} {summary.totalQty === 1 ? 'element' : 'elements'} · Rates are
              Hyderabad defaults — edit any rate, it is saved for next time.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-9 px-3.5 rounded-md bg-[#1D4ED8] text-xs font-medium text-white inline-flex items-center gap-1.5 hover:bg-[#1E40AF] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
            >
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Download CSV</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close estimate"
              className="w-8 h-8 rounded-md inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {summary.lines.length === 0 ? (
            <p className="text-sm text-slate-500">
              No elements placed yet — add elements from the library and the estimate will
              appear here.
            </p>
          ) : (
            <table className="w-full text-sm border-collapse" data-testid="estimate-table">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                  <th className="py-2 pr-2 font-medium">Category</th>
                  <th className="py-2 pr-2 font-medium">Qty</th>
                  <th className="py-2 pr-2 font-medium">Area</th>
                  <th className="py-2 pr-2 font-medium">Rate</th>
                  <th className="py-2 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {summary.lines.map((line) => (
                  <tr key={line.categoryId} className="border-b border-slate-100">
                    <td className="py-2 pr-2">
                      <div className="font-medium text-slate-900">{line.label}</div>
                      <div className="text-[11px] text-slate-500">{line.kinds.join(', ')}</div>
                    </td>
                    <td className="py-2 pr-2 font-mono tabular-nums">
                      {line.qty} {line.basis === 'unit' ? 'nos' : 'nos'}
                    </td>
                    <td className="py-2 pr-2 font-mono tabular-nums">
                      {line.totalAreaSqFt.toFixed(2)} sq ft
                    </td>
                    <td className="py-2 pr-2">
                      <span className="relative inline-flex items-center">
                        <span className="text-xs text-slate-400 mr-0.5">₹</span>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={line.rate}
                          onChange={(e) =>
                            handleRateChange(line.categoryId, Number(e.target.value))
                          }
                          aria-label={`${line.label} rate in rupees ${line.basis === 'area' ? 'per sq ft' : 'per unit'}`}
                          className="w-20 h-8 px-1.5 rounded-md bg-white border border-slate-300 font-mono tabular-nums text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                        />
                        <span className="ml-1 text-[11px] text-slate-500">
                          / {line.billUnit}
                        </span>
                      </span>
                    </td>
                    <td className="py-2 font-mono tabular-nums font-medium text-right text-slate-900">
                      {formatINR(line.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4} className="py-3 text-sm font-semibold text-slate-900">
                    Grand total
                  </td>
                  <td
                    className="py-3 font-mono tabular-nums font-semibold text-right text-[#1D4ED8] text-base"
                    data-testid="estimate-grand-total"
                  >
                    {formatINR(summary.grandTotal)}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
          <p className="text-[11px] text-slate-500">
            Indicative estimate only — unit categories are priced per piece, area categories
            (cladding, roof, structural) per sq ft of placed element area. Confirm rates with
            your vendor before quoting a client.
          </p>
        </div>
      </div>
    </div>
  );
}
