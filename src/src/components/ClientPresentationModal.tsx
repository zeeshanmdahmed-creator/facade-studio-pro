import { Printer, X } from 'lucide-react';
import type { ParapetColors } from '../lib/parapetDesigns';
import { useEffect, useMemo } from 'react';
import { buildBoqSummary, formatSqFt } from '../lib/boq';
import {
  ElevationModel,
  PARAPET_STYLES,
  formatFeetToFeetInches,
  formatInches,
} from '../lib/elevation';
import { FacadeElement } from '../lib/elements';
import { ProjectInfo, formatProjectDate } from '../lib/projectInfo';
import { OptionSlotId } from '../lib/storage';
import { ZeeshanWordmark } from './ZeeshanWordmark';

interface ClientPresentationModalProps {
  open: boolean;
  optionId: OptionSlotId;
  model: ElevationModel;
  elements: readonly FacadeElement[];
  parapetStyle: string;
  parapetColors?: ParapetColors;
  elevationImageUrl: string | null;
  projectName: string;
  projectInfo: ProjectInfo;
  side?: 'front' | 'left' | 'right' | 'rear';
  onClose: () => void;
}

/**
 * Client-facing presentation sheet: elevation preview, project details and
 * an element schedule table. "Download / Print PDF" calls window.print();
 * print CSS (index.css) shows ONLY this sheet and hides the app chrome.
 */
export function ClientPresentationModal({
  open,
  optionId,
  model,
  elements,
  parapetStyle,
  parapetColors,
  elevationImageUrl,
  projectName,
  projectInfo,
  side = 'front',
  onClose,
}: ClientPresentationModalProps) {
  const summary = useMemo(() => buildBoqSummary(elements), [elements]);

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

  const parapetName =
    PARAPET_STYLES.find((s) => s.id === parapetStyle)?.name ?? parapetStyle;

  return (
    <div
      className="print-root fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/35"
      role="dialog"
      aria-modal="true"
      aria-labelledby="presentation-modal-title"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="print-panel w-full max-w-4xl max-h-[88vh] flex flex-col rounded-lg bg-white border border-slate-200 shadow-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0 no-print">
          <div className="min-w-0">
            <h2 id="presentation-modal-title" className="text-base font-semibold text-slate-900">
              Client Presentation
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Clean client-facing sheet — print or save as PDF. Only this sheet prints.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3.5 rounded-md bg-[#1D4ED8] text-xs font-medium text-white inline-flex items-center gap-1.5 hover:bg-[#1E40AF] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Download / Print PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close client presentation"
              className="w-8 h-8 rounded-md inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable sheet */}
        <div className="print-scroll flex-1 overflow-y-auto">
          <div id="client-presentation-print" className="print-sheet p-6 sm:p-8 bg-white text-slate-900">
            <div className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-3">
              <div>
                <ZeeshanWordmark
                  size="md"
                />
                <div className="text-lg font-bold tracking-tight mt-2.5">
                  {projectInfo.projectName || projectName || (side === 'left' ? 'Left Side Elevation' : side === 'right' ? 'Right Side Elevation' : side === 'rear' ? 'Rear Elevation' : 'Front Elevation')} — Option {optionId}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {projectInfo.clientName
                    ? `Client: ${projectInfo.clientName} · `
                    : ''}
                  {projectInfo.projectAddress
                    ? `${projectInfo.projectAddress} · `
                    : ''}
                  {model.buildingCode} · {formatProjectDate(projectInfo.date)}
                </div>
              </div>
              <div className="text-right text-xs text-slate-600 leading-relaxed">
                <div>
                  Plot width:{' '}
                  <span className="font-mono tabular-nums font-medium text-slate-900">
                    {formatFeetToFeetInches(model.plotWidthFeet)}
                  </span>
                </div>
                <div>
                  Total height:{' '}
                  <span className="font-mono tabular-nums font-medium text-slate-900">
                    {formatInches(model.totalHeightInches)}
                  </span>
                </div>
                <div>
                  Floors:{' '}
                  <span className="font-medium text-slate-900">{model.buildingCode}</span>
                </div>
                <div>
                  Parapet:{' '}
                  <span className="font-medium text-slate-900">{parapetName}</span>
                </div>
              </div>
            </div>

            <div className="print-keep mt-4 border border-slate-200 rounded-md overflow-hidden bg-white">
              {elevationImageUrl ? (
                <img
                  src={elevationImageUrl}
                  alt={`Front elevation ${model.buildingCode}`}
                  className="w-full h-auto block"
                />
              ) : (
                <p className="p-6 text-sm text-slate-500">
                  Elevation preview unavailable — the canvas image could not be captured.
                </p>
              )}
            </div>

            <h3 className="print-page-break mt-6 text-sm font-semibold">Element schedule</h3>
            {summary.rows.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">
                No elements placed yet.
              </p>
            ) : (
              <table className="mt-2 w-full text-sm border-collapse">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b border-slate-300">
                    <th className="py-1.5 pr-2 font-medium">Mark</th>
                    <th className="py-1.5 pr-2 font-medium">Element</th>
                    <th className="py-1.5 pr-2 font-medium">Size</th>
                    <th className="py-1.5 pr-2 font-medium">Qty</th>
                    <th className="py-1.5 font-medium">Finish</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.rows.map((row) => (
                    <tr key={row.marksLabel} className="border-b border-slate-100">
                      <td className="py-1.5 pr-2 font-mono tabular-nums">{row.marksLabel}</td>
                      <td className="py-1.5 pr-2">{row.typeLabel}</td>
                      <td className="py-1.5 pr-2 font-mono tabular-nums">{row.sizeLabel}</td>
                      <td className="py-1.5 pr-2 font-mono tabular-nums">{row.qty}</td>
                      <td className="py-1.5">{row.finishLabel}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3} className="pt-2 text-xs font-semibold">
                      Total — {summary.totalQty}{' '}
                      {summary.totalQty === 1 ? 'element' : 'elements'}
                    </td>
                    <td colSpan={2} className="pt-2 text-xs font-mono tabular-nums text-right">
                      {formatSqFt(summary.totalAreaSqFt)} sq ft
                    </td>
                  </tr>
                </tfoot>
              </table>
            )}

            <p className="mt-6 pt-3 border-t border-slate-200 text-[11px] text-slate-500">
              Prepared with Facade Studio ·{' '}
              <strong>by Zeeshan Ahmed</strong> · Indicative design
              presentation — final
              dimensions and finishes to be confirmed on site.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
