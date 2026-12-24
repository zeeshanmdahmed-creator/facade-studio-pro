import { Download, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { buildBoqSummary, formatSqFt } from '../lib/boq';
import {
  BoqRateOverrides,
  loadBoqRateOverrides,
  priceBoq,
  saveBoqRateOverrides,
} from '../lib/boqRates';
import { formatINR, loadEstimateRates } from '../lib/estimate';
import {
  ElevationModel,
  formatFeetToFeetInches,
  formatInches,
} from '../lib/elevation';
import { FacadeElement } from '../lib/elements';
import { OptionSlotId } from '../lib/storage';
import { ProjectInfo } from '../lib/projectInfo';
import { ZeeshanWordmark } from './ZeeshanWordmark';

interface BoqModalProps {
  open: boolean;
  optionId: OptionSlotId;
  model: ElevationModel;
  elements: readonly FacadeElement[];
  projectInfo: ProjectInfo;
  onClose: () => void;
}

/**
 * Interactive Element Schedule & Bill of Quantities (BOQ) modal displaying:
 * - Detailed schedule table with Mark, Type, Size, Qty, Area each (sq ft),
 *   Total area (sq ft), and Finish
 * - Akil rate table: editable Rate per row (Rs/nos or Rs/sq ft by
 *   category), Amount and grand total; edited rates are saved
 * - Totals grouped by Element Type and by Finish / Material
 * - One-click 'Export BOQ CSV' download (priced)
 */
export function BoqModal({
  open,
  optionId,
  model,
  elements,
  projectInfo,
  onClose,
}: BoqModalProps) {
  const summary = useMemo(() => buildBoqSummary(elements, model), [elements, model]);
  const [overrides, setOverrides] = useState<BoqRateOverrides>(() =>
    loadBoqRateOverrides()
  );
  const priced = useMemo(
    () => priceBoq(summary, loadEstimateRates(), overrides),
    [summary, overrides]
  );
  const pricedByKey = useMemo(
    () => new Map(priced.rows.map((r) => [r.key, r])),
    [priced]
  );
  const handleRateChange = (key: string, nextRate: number) => {
    const safe =
      Number.isFinite(nextRate) && nextRate >= 0 ? Math.round(nextRate) : 0;
    const next = { ...overrides, [key]: safe };
    setOverrides(next);
    saveBoqRateOverrides(next);
  };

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

  const handleExportCsv = () => {
    const widthSlug = String(model.plotWidthFeet).replace('.', '_');
    const codeSlug = model.buildingCode.toLowerCase().replace('+', '');
    const optSlug = `opt-${optionId.toLowerCase()}`;
    const filename = `facade-studio-${codeSlug}-${widthSlug}ft-${optSlug}-boq.csv`;
    const esc = (v: string | number) =>
      /[",\r\n]/.test(String(v))
        ? `"${String(v).replace(/"/g, '""')}"`
        : String(v);
    const lines = [
      ['Mark', 'Item', 'Size', 'Qty', 'Unit', 'Rate (INR)', 'Amount (INR)', 'Finish']
        .map(esc)
        .join(','),
      ...priced.rows.map((r) =>
        [
          r.marksLabel,
          r.typeLabel,
          r.sizeLabel,
          r.basis === 'area' ? r.billQty.toFixed(2) : r.qty,
          r.unit,
          r.rate,
          r.amount,
          r.finishLabel,
        ]
          .map(esc)
          .join(',')
      ),
      ['GRAND TOTAL', '', '', priced.totalQty, '', '', priced.grandTotal, '']
        .map(esc)
        .join(','),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/35"
      role="dialog"
      aria-modal="true"
      aria-labelledby="boq-modal-title"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-6xl max-h-[88vh] flex flex-col rounded-lg bg-white border border-slate-200 shadow-lg overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <ZeeshanWordmark
              size="sm"
            />
            <h2
              id="boq-modal-title"
              className="text-base font-semibold text-slate-900 mt-2"
            >
              Element Schedule &amp; Bill of Quantities
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {projectInfo.projectName ? `${projectInfo.projectName} · ` : ''}
              {projectInfo.clientName ? `Client: ${projectInfo.clientName} · ` : ''}
              Opt {optionId} · {model.buildingCode} ·{' '}
              <span className="font-mono tabular-nums">
                {formatFeetToFeetInches(model.plotWidthFeet)} W ×{' '}
                {formatInches(model.totalHeightInches)} H
              </span>{' '}
              · {summary.totalQty}{' '}
              {summary.totalQty === 1 ? 'element' : 'elements'} ·{' '}
              <span className="font-mono tabular-nums font-medium text-slate-700">
                {formatSqFt(summary.totalAreaSqFt)} sq ft
              </span>{' '}
              · BOQ total{' '}
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {formatINR(priced.grandTotal)}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-9 px-3.5 rounded-md bg-[#1D4ED8] text-xs font-medium text-white inline-flex items-center gap-1.5 hover:bg-[#1E40AF] active:bg-[#1E3A8A] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
            >
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Export BOQ CSV</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Bill of Quantities"
              className="w-8 h-8 rounded-md inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Primary Element Schedule Table */}
          <section>
            <div className="flex items-baseline justify-between gap-2 mb-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Element Schedule
              </h3>
              <span className="text-[11px] text-slate-500">
                Area computed as decimal width × height (sq ft)
              </span>
            </div>

            <div className="border border-slate-200 rounded-md overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                    <th className="py-2 px-3 whitespace-nowrap">Mark</th>
                    <th className="py-2 px-3">Type</th>
                    <th className="py-2 px-3 whitespace-nowrap">Size</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">
                      Qty
                    </th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">
                      Area each (sq ft)
                    </th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">
                      Total area (sq ft)
                    </th>
                    <th className="py-2 px-3 whitespace-nowrap">Finish</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">
                      Rate (₹) — editable
                    </th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="py-6 px-3 text-center text-slate-500"
                      >
                        No elements placed
                      </td>
                    </tr>
                  ) : (
                    summary.rows.map((row) => (
                      <tr
                        key={`${row.marksLabel}-${row.finishLabel}`}
                        className="hover:bg-slate-50/70"
                      >
                        <td className="py-2 px-3 font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                          {row.marksLabel}
                        </td>
                        <td className="py-2 px-3 text-slate-800 font-medium">
                          {row.typeLabel}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {row.sizeLabel}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums text-right font-semibold text-slate-900">
                          {row.qty}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums text-right text-slate-700">
                          {formatSqFt(row.areaEachSqFt)}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums text-right font-semibold text-slate-900">
                          {formatSqFt(row.totalAreaSqFt)}
                        </td>
                        <td className="py-2 px-3 text-slate-700 max-w-[190px]">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-[2px] border border-slate-300 shrink-0"
                              style={{ backgroundColor: row.colorHex }}
                              aria-hidden="true"
                            />
                            <span>{row.finishLabel}</span>
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          {(() => {
                            const pr = pricedByKey.get(
                              `${row.kind}|${row.sizeLabel}|${row.finishLabel}`
                            );
                            if (!pr) return null;
                            return (
                              <span className="inline-flex items-center gap-1 justify-end">
                                ₹
                                <input
                                  aria-label={`BOQ rate for ${row.typeLabel} in rupees per ${pr.unit}`}
                                  type="number"
                                  min={0}
                                  value={pr.rate}
                                  onChange={(e) =>
                                    handleRateChange(pr.key, Number(e.target.value))
                                  }
                                  className="w-20 h-7 rounded border border-slate-300 px-1.5 text-xs font-mono tabular-nums text-right"
                                />
                                <span className="text-[10px] text-slate-500">
                                  /{pr.unit}
                                </span>
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums text-right font-semibold text-slate-900 whitespace-nowrap">
                          {formatINR(
                            pricedByKey.get(
                              `${row.kind}|${row.sizeLabel}|${row.finishLabel}`
                            )?.amount ?? 0
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {summary.rows.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-50 border-t border-slate-200 font-semibold text-slate-900">
                      <td colSpan={3} className="py-2 px-3">
                        Grand Total
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right">
                        {summary.totalQty}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-400">—</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right">
                        {formatSqFt(summary.totalAreaSqFt)}
                      </td>
                      <td className="py-2 px-3" />
                      <td className="py-2 px-3" />
                      <td className="py-2 px-3 font-mono tabular-nums text-right font-bold text-slate-900 whitespace-nowrap">
                        {formatINR(priced.grandTotal)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </section>

          {/* Grouped Totals: by Element Type & by Finish / Material */}
          {summary.rows.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Totals by Element Type */}
              <section>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600 mb-2">
                  Totals by Element Type
                </h3>
                <div className="border border-slate-200 rounded-md overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        <th className="py-2 px-3">Element Type</th>
                        <th className="py-2 px-3 text-right whitespace-nowrap">
                          Qty
                        </th>
                        <th className="py-2 px-3 text-right whitespace-nowrap">
                          Total area (sq ft)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {summary.totalsByType.map((item) => (
                        <tr key={item.kind} className="hover:bg-slate-50/70">
                          <td className="py-1.5 px-3 font-medium text-slate-800">
                            {item.typeLabel}
                          </td>
                          <td className="py-1.5 px-3 font-mono tabular-nums text-right text-slate-700">
                            {item.qty}
                          </td>
                          <td className="py-1.5 px-3 font-mono tabular-nums text-right font-semibold text-slate-900">
                            {formatSqFt(item.totalAreaSqFt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-50 border-t border-slate-200 font-semibold text-slate-900">
                        <td className="py-1.5 px-3">Total</td>
                        <td className="py-1.5 px-3 font-mono tabular-nums text-right">
                          {summary.totalQty}
                        </td>
                        <td className="py-1.5 px-3 font-mono tabular-nums text-right">
                          {formatSqFt(summary.totalAreaSqFt)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>

              {/* Totals by Finish / Material */}
              <section>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600 mb-2">
                  Totals by Finish / Material
                </h3>
                <div className="border border-slate-200 rounded-md overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        <th className="py-2 px-3">Finish / Material</th>
                        <th className="py-2 px-3 text-right whitespace-nowrap">
                          Qty
                        </th>
                        <th className="py-2 px-3 text-right whitespace-nowrap">
                          Total area (sq ft)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {summary.totalsByFinish.map((item) => (
                        <tr
                          key={item.finishLabel}
                          className="hover:bg-slate-50/70"
                        >
                          <td className="py-1.5 px-3 text-slate-800 font-medium">
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="w-2.5 h-2.5 rounded-[2px] border border-slate-300 shrink-0"
                                style={{ backgroundColor: item.colorHex }}
                                aria-hidden="true"
                              />
                              <span>{item.finishLabel}</span>
                            </span>
                          </td>
                          <td className="py-1.5 px-3 font-mono tabular-nums text-right text-slate-700">
                            {item.qty}
                          </td>
                          <td className="py-1.5 px-3 font-mono tabular-nums text-right font-semibold text-slate-900">
                            {formatSqFt(item.totalAreaSqFt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-50 border-t border-slate-200 font-semibold text-slate-900">
                        <td className="py-1.5 px-3">Total</td>
                        <td className="py-1.5 px-3 font-mono tabular-nums text-right">
                          {summary.totalQty}
                        </td>
                        <td className="py-1.5 px-3 font-mono tabular-nums text-right">
                          {formatSqFt(summary.totalAreaSqFt)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
