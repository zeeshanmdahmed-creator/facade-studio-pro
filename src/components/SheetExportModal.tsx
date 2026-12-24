import { Download, Printer, X } from 'lucide-react';
import { FormEvent, useEffect, useRef } from 'react';
import {
  SheetExportOptions,
  SheetOptionSelection,
  SheetPaperSize,
} from '../lib/exportSheet';
import { ProjectInfo, formatProjectDate } from '../lib/projectInfo';

interface SheetExportModalProps {
  open: boolean;
  options: SheetExportOptions;
  projectInfo: ProjectInfo;
  onProjectInfoChange: (next: ProjectInfo) => void;
  scaleLabel: string;
  isExporting: boolean;
  onChange: (next: SheetExportOptions) => void;
  onDownload: () => void;
  onPrintA3: () => void;
  onDownloadPdf: () => void;
  onClose: () => void;
}

const PAPER_SIZES: readonly {
  id: SheetPaperSize;
  label: string;
  dimensions: string;
}[] = [
  { id: 'A4', label: 'A4 Landscape', dimensions: '297 × 210 mm' },
  { id: 'A3', label: 'A3 Landscape', dimensions: '420 × 297 mm' },
];

const OPTION_SELECTIONS: readonly {
  id: SheetOptionSelection;
  label: string;
}[] = [
  { id: 'both', label: 'Both options' },
  { id: 'option-a', label: 'Option A only' },
  { id: 'option-b', label: 'Option B only' },
];

/**
 * Compact export panel for configuring paper size and title block fields
 * before downloading a framed presentation sheet PNG or printing a
 * print-ready A3 sheet (PDF via the browser print dialog).
 * Project / client / drawn-by / checked-by come from the single Project
 * Info form — editing them here updates it everywhere.
 */
export function SheetExportModal({
  open,
  options,
  projectInfo,
  onProjectInfoChange,
  scaleLabel,
  isExporting,
  onChange,
  onDownload,
  onPrintA3,
  onDownloadPdf,
  onClose,
}: SheetExportModalProps) {
  const projectInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;

    projectInputRef.current?.focus();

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

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isExporting) {
      onDownload();
    }
  };

  const setInfo = <K extends keyof ProjectInfo>(key: K, value: ProjectInfo[K]) =>
    onProjectInfoChange({ ...projectInfo, [key]: value });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-export-modal-title"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && !isExporting) {
          onClose();
        }
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-lg bg-white border border-slate-200 shadow-lg p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="sheet-export-modal-title"
              className="text-base font-semibold text-slate-900"
            >
              Sheet export
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Framed presentation PNG with title block, north arrow &amp;
              revision table — print a ready A3 sheet, or download the
              vector PDF sheet (views first, then BOQ + estimate).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            aria-label="Close sheet export panel"
            className="w-8 h-8 -mt-1 -mr-1 rounded-md inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* 1. Paper size: A4 or A3 Landscape */}
        <div className="mt-4">
          <span className="block text-xs font-semibold text-slate-900 mb-1.5">
            Paper size
          </span>
          <div
            className="grid grid-cols-2 gap-2"
            role="group"
            aria-label="Sheet paper size"
          >
            {PAPER_SIZES.map((size) => {
              const active = options.paperSize === size.id;
              return (
                <button
                  key={size.id}
                  type="button"
                  onClick={() => onChange({ ...options, paperSize: size.id })}
                  aria-pressed={active}
                  className={`p-2.5 rounded-md border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                    active
                      ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-semibold leading-tight">
                    {size.label}
                  </div>
                  <div
                    className={`mt-0.5 font-mono tabular-nums text-[11px] ${
                      active ? 'text-[#1D4ED8]/80' : 'text-slate-500'
                    }`}
                  >
                    {size.dimensions}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Options on sheet */}
        <div className="mt-4">
          <span className="block text-xs font-semibold text-slate-900 mb-1.5">
            Options on sheet
          </span>
          <div
            className="grid grid-cols-3 gap-2"
            role="group"
            aria-label="Options on sheet"
          >
            {OPTION_SELECTIONS.map((choice) => {
              const active = options.optionSelection === choice.id;
              return (
                <button
                  key={choice.id}
                  type="button"
                  onClick={() =>
                    onChange({ ...options, optionSelection: choice.id })
                  }
                  aria-pressed={active}
                  className={`h-9 px-2 rounded-md border text-xs font-semibold text-center transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                    active
                      ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {choice.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Title block fields (shared Project Info — edit once, everywhere) */}
        <div className="mt-4 space-y-3">
          <p className="text-[11px] text-slate-500">
            Title block details come from Project Info — the same values print
            on the A3 sheet, the client presentation and the estimate / BOQ.
          </p>
          <div>
            <label
              htmlFor="sheet-project-name"
              className="block text-xs font-semibold text-slate-900 mb-1"
            >
              Project name
            </label>
            <input
              ref={projectInputRef}
              id="sheet-project-name"
              type="text"
              value={projectInfo.projectName}
              onChange={(e) => setInfo('projectName', e.target.value)}
              placeholder="e.g. Sharma Residence"
              className="w-full h-9 px-3 rounded-md bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="sheet-client-name"
              className="block text-xs font-semibold text-slate-900 mb-1"
            >
              Client name
            </label>
            <input
              id="sheet-client-name"
              type="text"
              value={projectInfo.clientName}
              onChange={(e) => setInfo('clientName', e.target.value)}
              placeholder="e.g. Rajesh Sharma"
              className="w-full h-9 px-3 rounded-md bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="sheet-drawn-by"
                className="block text-xs font-semibold text-slate-900 mb-1"
              >
                Drawn by
              </label>
              <input
                id="sheet-drawn-by"
                type="text"
                value={projectInfo.drawnBy}
                onChange={(e) => setInfo('drawnBy', e.target.value)}
                placeholder="Zeeshan Ahmed"
                className="w-full h-9 px-3 rounded-md bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
              />
            </div>
            <div>
              <label
                htmlFor="sheet-checked-by"
                className="block text-xs font-semibold text-slate-900 mb-1"
              >
                Checked by
              </label>
              <input
                id="sheet-checked-by"
                type="text"
                value={projectInfo.checkedBy}
                onChange={(e) => setInfo('checkedBy', e.target.value)}
                placeholder="—"
                className="w-full h-9 px-3 rounded-md bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="sheet-drawing-title"
              className="block text-xs font-semibold text-slate-900 mb-1"
            >
              Drawing title
            </label>
            <input
              id="sheet-drawing-title"
              type="text"
              value={options.drawingTitle}
              onChange={(e) =>
                onChange({ ...options, drawingTitle: e.target.value })
              }
              placeholder="Front Elevation"
              className="w-full h-9 px-3 rounded-md bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
            />
          </div>
        </div>

        {/* 3. Element dimensions toggle (sheet-only) */}
        <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-3">
          <div>
            <label
              htmlFor="sheet-element-dimensions"
              className="block text-xs font-semibold text-slate-900 cursor-pointer"
            >
              Element dimensions
            </label>
            <p className="text-[11px] text-slate-500">
              Show width × height next to each placed element on the sheet.
            </p>
          </div>
          <button
            id="sheet-element-dimensions"
            type="button"
            role="switch"
            aria-checked={options.showElementDimensions}
            onClick={() =>
              onChange({
                ...options,
                showElementDimensions: !options.showElementDimensions,
              })
            }
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 ${
              options.showElementDimensions ? 'bg-[#1D4ED8]' : 'bg-slate-300'
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
                options.showElementDimensions
                  ? 'translate-x-[18px]'
                  : 'translate-x-[3px]'
              }`}
            />
          </button>
        </div>

        {/* Quiet auto-filled scale & date summary */}
        <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>Scale</span>
            <span className="font-mono tabular-nums font-medium text-slate-800">
              {scaleLabel}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span>Date</span>
            <span className="font-mono tabular-nums text-slate-700">
              {formatProjectDate(projectInfo.date)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span>Rev</span>
            <span className="font-mono tabular-nums font-medium text-slate-800">
              {projectInfo.revisions[projectInfo.revisions.length - 1]?.rev ?? '0'}
            </span>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            className="h-9 px-3.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onPrintA3}
            disabled={isExporting}
            className="h-9 px-4 rounded-md border border-[#1D4ED8] bg-white text-xs font-medium text-[#1D4ED8] inline-flex items-center gap-1.5 hover:bg-[#EFF6FF] disabled:opacity-60 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Print A3 sheet (PDF)</span>
          </button>
          <button
            type="button"
            onClick={onDownloadPdf}
            disabled={isExporting}
            className="h-9 px-4 rounded-md border border-[#1D4ED8] bg-white text-xs font-medium text-[#1D4ED8] inline-flex items-center gap-1.5 hover:bg-[#EFF6FF] disabled:opacity-60 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Vector PDF sheet</span>
          </button>
          <button
            type="submit"
            disabled={isExporting}
            className="h-9 px-4 rounded-md bg-[#1D4ED8] text-xs font-medium text-white inline-flex items-center gap-1.5 hover:bg-[#1E40AF] active:bg-[#1E3A8A] disabled:opacity-60 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{isExporting ? 'Exporting…' : 'Download sheet PNG'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
