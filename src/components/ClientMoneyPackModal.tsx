import { Download, MessageCircle, Printer, Share2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { encodeQr, qrSvgPath } from '../lib/archQr';
import { buildBoqSummary, formatSqFt } from '../lib/boq';
import {
  BoqRateOverrides,
  loadBoqRateOverrides,
  priceBoq,
  saveBoqRateOverrides,
} from '../lib/boqRates';
import { buildClientPackPdf, downloadPdf } from '../lib/exportPdf';
import {
  ElevationModel,
  formatFeetToFeetInches,
  formatInches,
} from '../lib/elevation';
import { FacadeElement } from '../lib/elements';
import {
  EstimateRate,
  buildEstimate,
  formatINR,
  loadEstimateRates,
  saveEstimateRates,
} from '../lib/estimate';
import { ProjectInfo, formatProjectDate } from '../lib/projectInfo';
import { OptionSlotId } from '../lib/storage';
import { ZeeshanWordmark } from './ZeeshanWordmark';

interface ClientMoneyPackModalProps {
  open: boolean;
  optionId: OptionSlotId;
  model: ElevationModel;
  elements: readonly FacadeElement[];
  elevationImageUrl: string | null;
  projectName: string;
  projectInfo: ProjectInfo;
  side?: 'front' | 'left' | 'right' | 'rear';
  onClose: () => void;
}

const SIDE_TITLE: Record<string, string> = {
  front: 'Front Elevation',
  left: 'Left Side Elevation',
  right: 'Right Side Elevation',
  rear: 'Rear Elevation',
};

/**
 * One-click Client Money Pack: presentation + estimate (editable rates)
 * + priced BOQ (editable Akil rates) in one VECTOR PDF pack (views
 * first, data after, no raster, no repeated rows), plus a WhatsApp
 * share link and own-encoder QR. WhatsApp links cannot attach a
 * generated PDF, so the honest flow is: download the PDF, then share
 * the message / scan the QR and attach the saved PDF in WhatsApp.
 * Where the device supports it, Web Share shares the PDF file itself.
 */
export function ClientMoneyPackModal({
  open,
  optionId,
  model,
  elements,
  elevationImageUrl,
  projectName,
  projectInfo,
  side = 'front',
  onClose,
}: ClientMoneyPackModalProps) {
  const [rates, setRates] = useState<EstimateRate[]>(() => loadEstimateRates());
  const [boqOverrides, setBoqOverrides] = useState<BoqRateOverrides>(() =>
    loadBoqRateOverrides()
  );
  const boq = useMemo(() => buildBoqSummary(elements), [elements]);
  const pricedBoq = useMemo(
    () => priceBoq(boq, rates, boqOverrides),
    [boq, rates, boqOverrides]
  );
  const estimate = useMemo(() => buildEstimate(elements, rates), [elements, rates]);

  useEffect(() => {
    if (!open) return;
    setRates(loadEstimateRates());
    setBoqOverrides(loadBoqRateOverrides());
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

  const title =
    projectInfo.projectName || projectName || SIDE_TITLE[side] || 'Front Elevation';
  const shareText = [
    `Assalamu alaikum${projectInfo.clientName ? ` ${projectInfo.clientName}` : ''},`,
    `Your facade design pack is ready: ${title} (${model.buildingCode}, ${formatFeetToFeetInches(model.plotWidthFeet)} wide).`,
    `Indicative estimate: ${formatINR(estimate.grandTotal)} for ${estimate.totalQty} elements (rates inside the pack, editable).`,
    `Full presentation, estimate and BOQ are in the PDF I am attaching.`,
    `— by Zeeshan Ahmed`,
  ].join('\n');
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  // Concise text for the QR so it fits a scannable QR version (<=213 bytes).
  const qrText =
    `Facade pack ready: ${title.slice(0, 28)} ` +
    `${model.buildingCode}. Estimate ${formatINR(estimate.grandTotal).replace('₹', 'Rs. ')}. ` +
    `PDF attached. - Zeeshan`;
  const qrWhatsappUrl = `https://wa.me/?text=${encodeURIComponent(qrText)}`;
  const qr = encodeQr(qrWhatsappUrl);

  const handleRateChange = (categoryId: string, nextRate: number) => {
    const safe = Number.isFinite(nextRate) && nextRate >= 0 ? Math.round(nextRate) : 0;
    const next = rates.map((r) =>
      r.categoryId === categoryId ? { ...r, rate: safe } : r
    );
    setRates(next);
    saveEstimateRates(next);
  };

  const handleBoqRateChange = (key: string, nextRate: number) => {
    const safe =
      Number.isFinite(nextRate) && nextRate >= 0 ? Math.round(nextRate) : 0;
    const next = { ...boqOverrides, [key]: safe };
    setBoqOverrides(next);
    saveBoqRateOverrides(next);
  };

  const buildPackBytes = () =>
    buildClientPackPdf({
      title,
      optionId,
      projectInfo,
      views: [
        {
          side,
          label: SIDE_TITLE[side] ?? 'Front Elevation',
          model,
          elements: elements.filter((el) => (el.side ?? 'front') === side),
        },
      ],
      elements,
      categoryRates: rates,
      whatsappUrl: qrWhatsappUrl,
      whatsappText: qrText,
    });

  const packFilename = `facade-studio-opt-${optionId.toLowerCase()}-${side}-client-pack.pdf`;

  const handleDownloadPackPdf = () => {
    downloadPdf(buildPackBytes(), packFilename);
  };

  const handleWebShare = async () => {
    try {
      const file = new File([buildPackBytes().buffer as ArrayBuffer], packFilename, {
        type: 'application/pdf',
      });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: `${title} — Client Pack`,
          text: shareText,
          files: [file],
        });
        return;
      }
      await navigator.share({ title: `${title} — Client Pack`, text: shareText });
    } catch {
      /* user cancelled share sheet */
    }
  };

  const header = (pageLabel: string) => (
    <div className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-3">
      <div>
        <ZeeshanWordmark size="md" />
        <div className="text-lg font-bold tracking-tight mt-2.5">
          {title} — {pageLabel} · Option {optionId}
        </div>
        <div className="text-xs text-slate-500 mt-0.5">
          {projectInfo.clientName ? `Client: ${projectInfo.clientName} · ` : ''}
          {projectInfo.projectAddress ? `${projectInfo.projectAddress} · ` : ''}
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
        <div className="font-extrabold text-sm text-slate-900">by Zeeshan Ahmed</div>
      </div>
    </div>
  );

  const footer = (
    <p className="mt-6 pt-3 border-t border-slate-200 text-[11px] text-slate-500">
      Prepared with Facade Studio · <strong>by Zeeshan Ahmed</strong> ·
      Indicative presentation and estimate — final dimensions, finishes and
      rates to be confirmed on site before work begins.
    </p>
  );

  return (
    <div
      className="print-root fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/35"
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-pack-title"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="print-panel w-full max-w-4xl max-h-[88vh] flex flex-col rounded-lg bg-white border border-slate-200 shadow-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0 no-print">
          <div className="min-w-0">
            <h2 id="client-pack-title" className="text-base font-semibold text-slate-900">
              Client Money Pack — one click
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Presentation + Estimate + priced BOQ in one vector PDF
              (views first, data after). Edit any rate below, download
              the PDF, then WhatsApp it to the client (attach the saved
              PDF in WhatsApp, or scan the QR on page 1).
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            <button
              type="button"
              onClick={handleDownloadPackPdf}
              className="h-9 px-3.5 rounded-md bg-[#1D4ED8] text-xs font-medium text-white inline-flex items-center gap-1.5 hover:bg-[#1E40AF] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
            >
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Download PDF pack</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Print</span>
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="h-9 px-3.5 rounded-md bg-[#128C4B] text-xs font-medium text-white inline-flex items-center gap-1.5 hover:bg-[#0E7340] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#128C4B] focus-visible:ring-offset-2"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>WhatsApp client</span>
            </a>
            {typeof navigator !== 'undefined' && 'share' in navigator && (
              <button
                type="button"
                onClick={() => void handleWebShare()}
                className="h-9 px-3.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Share</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close client money pack"
              className="w-8 h-8 rounded-md inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="print-scroll flex-1 overflow-y-auto">
          <div id="client-money-pack" data-print-id="client-presentation-print" className="print-sheet p-6 sm:p-8 bg-white text-slate-900">
            {/* Page 1 — Presentation */}
            {header('Presentation')}
            <div className="print-keep mt-4 border border-slate-200 rounded-md overflow-hidden bg-white">
              {elevationImageUrl ? (
                <img
                  src={elevationImageUrl}
                  alt={`${SIDE_TITLE[side]} ${model.buildingCode}`}
                  className="w-full h-auto block"
                />
              ) : (
                <p className="p-6 text-sm text-slate-500">
                  Elevation preview unavailable — the canvas image could not be captured.
                </p>
              )}
            </div>
            <div className="print-keep mt-4 grid grid-cols-3 gap-3 text-center">
              <div className="border border-slate-200 rounded-md py-3">
                <div className="text-base font-bold">{boq.totalQty}</div>
                <div className="text-[11px] text-slate-500">Design elements</div>
              </div>
              <div className="border border-slate-200 rounded-md py-3">
                <div className="text-base font-bold">{formatSqFt(boq.totalAreaSqFt)} sq ft</div>
                <div className="text-[11px] text-slate-500">Element area</div>
              </div>
              <div className="border border-slate-200 rounded-md py-3">
                <div className="text-base font-bold">{formatINR(estimate.grandTotal)}</div>
                <div className="text-[11px] text-slate-500">Indicative estimate</div>
              </div>
            </div>
            {qr && (
              <div className="print-keep mt-4 flex items-center gap-4">
                <a
                  href={qrWhatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="WhatsApp share QR code"
                  className="shrink-0 border border-slate-200 rounded-md p-1.5 bg-white"
                >
                  <svg
                    viewBox={`-2 -2 ${qr.size + 4} ${qr.size + 4}`}
                    className="w-24 h-24 block"
                    role="img"
                    aria-label="QR code linking to WhatsApp with the pack message"
                  >
                    <rect x={-2} y={-2} width={qr.size + 4} height={qr.size + 4} fill="#FFFFFF" />
                    <path d={qrSvgPath(qr)} fill="#111827" />
                  </svg>
                </a>
                <div className="text-xs text-slate-600 leading-relaxed">
                  <div className="text-sm font-semibold text-[#128C4B]">
                    Scan to WhatsApp
                  </div>
                  Opens WhatsApp with the pack message ready. Attach the
                  downloaded PDF in the chat before sending.
                  <div className="mt-1 font-mono text-[10px] text-[#1D4ED8] break-all">
                    {qrWhatsappUrl}
                  </div>
                </div>
              </div>
            )}
            {footer}

            {/* Page 2 — Estimate with editable rates */}
            <div className="print-page-break pt-2">
              {header('Estimate')}
              <p className="mt-3 text-xs text-slate-500 no-print">
                Rates are editable — type a new rate and the pack updates.
                Saved for next time.
              </p>
              {estimate.lines.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">No elements placed yet.</p>
              ) : (
                <table className="mt-3 w-full text-sm border-collapse">
                  <thead>
                    <tr className="text-left text-xs text-slate-500 border-b border-slate-300">
                      <th className="py-1.5 pr-2 font-medium">Category</th>
                      <th className="py-1.5 pr-2 font-medium">Items</th>
                      <th className="py-1.5 pr-2 font-medium">Qty</th>
                      <th className="py-1.5 pr-2 font-medium">Rate (₹)</th>
                      <th className="py-1.5 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {estimate.lines.map((line) => (
                      <tr key={line.categoryId} className="border-b border-slate-100 align-top">
                        <td className="py-2 pr-2 font-medium">{line.label}</td>
                        <td className="py-2 pr-2 text-xs text-slate-600">{line.kinds.join(', ')}</td>
                        <td className="py-2 pr-2 font-mono tabular-nums whitespace-nowrap">
                          {line.basis === 'area'
                            ? `${line.billQty.toFixed(1)} sq ft`
                            : `${line.qty} nos`}
                        </td>
                        <td className="py-2 pr-2 whitespace-nowrap">
                          <span className="no-print inline-flex items-center gap-1">
                            ₹
                            <input
                              aria-label={`Rate for ${line.label} in rupees ${line.basis === 'area' ? 'per sq ft' : 'per unit'}`}
                              type="number"
                              min={0}
                              value={line.rate}
                              onChange={(e) => handleRateChange(line.categoryId, Number(e.target.value))}
                              className="w-24 h-7 rounded border border-slate-300 px-1.5 text-xs font-mono tabular-nums"
                            />
                            <span className="text-[10px] text-slate-500">
                              {line.basis === 'area' ? '/sq ft' : '/unit'}
                            </span>
                          </span>
                          <span className="hidden print:inline font-mono tabular-nums">
                            {formatINR(line.rate)} {line.basis === 'area' ? '/sq ft' : '/unit'}
                          </span>
                        </td>
                        <td className="py-2 font-mono tabular-nums text-right whitespace-nowrap">
                          {formatINR(line.lineTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={4} className="pt-3 text-sm font-bold">
                        Grand total (indicative)
                      </td>
                      <td className="pt-3 text-sm font-bold font-mono tabular-nums text-right">
                        {formatINR(estimate.grandTotal)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
              {footer}
            </div>

            {/* Page 3 — BOQ */}
            <div className="print-page-break pt-2">
              {header('Bill of Quantities')}
              {boq.rows.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">No elements placed yet.</p>
              ) : (
                <table className="mt-3 w-full text-sm border-collapse">
                  <thead>
                    <tr className="text-left text-xs text-slate-500 border-b border-slate-300">
                      <th className="py-1.5 pr-2 font-medium">Mark</th>
                      <th className="py-1.5 pr-2 font-medium">Element</th>
                      <th className="py-1.5 pr-2 font-medium">Size</th>
                      <th className="py-1.5 pr-2 font-medium">Qty</th>
                      <th className="py-1.5 pr-2 font-medium">Finish</th>
                      <th className="py-1.5 pr-2 font-medium">Rate (₹)</th>
                      <th className="py-1.5 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pricedBoq.rows.map((row) => (
                      <tr key={row.key} className="border-b border-slate-100">
                        <td className="py-1.5 pr-2 font-mono tabular-nums">{row.marksLabel}</td>
                        <td className="py-1.5 pr-2">{row.typeLabel}</td>
                        <td className="py-1.5 pr-2 font-mono tabular-nums">{row.sizeLabel}</td>
                        <td className="py-1.5 pr-2 font-mono tabular-nums">
                          {row.basis === 'area'
                            ? `${row.billQty.toFixed(1)} sq ft`
                            : `${row.qty} nos`}
                        </td>
                        <td className="py-1.5 pr-2">{row.finishLabel}</td>
                        <td className="py-1.5 pr-2 whitespace-nowrap">
                          <span className="no-print inline-flex items-center gap-1">
                            ₹
                            <input
                              aria-label={`BOQ rate for ${row.typeLabel} in rupees per ${row.unit}`}
                              type="number"
                              min={0}
                              value={row.rate}
                              onChange={(e) =>
                                handleBoqRateChange(row.key, Number(e.target.value))
                              }
                              className="w-24 h-7 rounded border border-slate-300 px-1.5 text-xs font-mono tabular-nums"
                            />
                            <span className="text-[10px] text-slate-500">/{row.unit}</span>
                          </span>
                          <span className="hidden print:inline font-mono tabular-nums">
                            {formatINR(row.rate)}/{row.unit}
                          </span>
                        </td>
                        <td className="py-1.5 font-mono tabular-nums text-right whitespace-nowrap">
                          {formatINR(row.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={3} className="pt-2 text-xs font-semibold">
                        Total — {boq.totalQty} {boq.totalQty === 1 ? 'element' : 'elements'}
                        {' '}(all four elevations, shared corners counted once)
                      </td>
                      <td colSpan={3} className="pt-2 text-xs font-mono tabular-nums text-right">
                        {formatSqFt(boq.totalAreaSqFt)} sq ft ·{' '}
                        {formatINR(pricedBoq.grandTotal)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
              {footer}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
