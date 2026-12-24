import { Check, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { MATERIAL_SWATCHES, parseStrictHex6 } from '../lib/colors';
import {
  ColourScheme,
  generateColourScheme,
} from '../lib/colorScheme';

interface ColourSchemeModalProps {
  open: boolean;
  baseHex: string;
  onApply: (scheme: ColourScheme) => void;
  onClose: () => void;
}

/**
 * Colour Scheme Generator — 3-colour rule: base + shade + accent
 * (stone / wood / terracotta family). "Apply to facade" sets the ground
 * floor to the accent and upper floors to the base.
 */
export function ColourSchemeModal({
  open,
  baseHex,
  onApply,
  onClose,
}: ColourSchemeModalProps) {
  const [baseInput, setBaseInput] = useState<string>(baseHex);
  const scheme = useMemo(() => generateColourScheme(baseInput), [baseInput]);

  useEffect(() => {
    if (open) setBaseInput(baseHex);
  }, [open, baseHex]);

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

  const swatches = [scheme.base, scheme.shade, scheme.accent];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/35"
      role="dialog"
      aria-modal="true"
      aria-labelledby="colour-scheme-modal-title"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[88vh] flex flex-col rounded-lg bg-white border border-slate-200 shadow-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 id="colour-scheme-modal-title" className="text-base font-semibold text-slate-900">
              Colour Scheme Generator
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              3-colour rule: base + shade + one stone / wood / terracotta accent.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close colour scheme generator"
            className="w-8 h-8 rounded-md inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <div>
            <label htmlFor="scheme-base-colour" className="block text-xs font-medium text-slate-700 mb-1.5">
              Base colour
            </label>
            <div className="flex items-center gap-2">
              <input
                id="scheme-base-colour"
                type="color"
                value={parseStrictHex6(baseInput) ?? '#FFFFFF'}
                onChange={(e) => setBaseInput(e.target.value)}
                aria-label="Base colour picker"
                className="w-10 h-9 p-0.5 rounded-md border border-slate-300 bg-white cursor-pointer"
              />
              <input
                type="text"
                value={baseInput}
                onChange={(e) => setBaseInput(e.target.value)}
                aria-label="Base colour hex"
                placeholder="#FFFFFF"
                className="flex-1 h-9 px-2.5 rounded-md bg-white border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {MATERIAL_SWATCHES.map((sw) => (
                <button
                  key={sw.id}
                  type="button"
                  onClick={() => setBaseInput(sw.hex)}
                  title={sw.name}
                  aria-label={`Use ${sw.name} as base`}
                  className="w-6 h-6 rounded border border-slate-300 hover:scale-110 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
                  style={{ backgroundColor: sw.hex }}
                />
              ))}
            </div>
          </div>

          <div data-testid="colour-scheme-swatches">
            <div className="text-xs font-semibold text-slate-900 mb-2">Your 3-colour scheme</div>
            <div className="grid grid-cols-3 gap-2">
              {swatches.map((sw) => (
                <div key={sw.role} className="rounded-md border border-slate-200 overflow-hidden">
                  <div className="h-14 w-full border-b border-slate-200" style={{ backgroundColor: sw.hex }} />
                  <div className="p-2">
                    <div className="text-[11px] font-semibold text-slate-900">{sw.role}</div>
                    <div className="text-[11px] text-slate-600 leading-tight">{sw.name}</div>
                    <div className="font-mono tabular-nums text-[11px] text-slate-500">{sw.hex}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            Apply sets the ground floor to the accent (stone / wood / terracotta) and every
            upper floor to the base colour.
          </p>

          <button
            type="button"
            onClick={() => onApply(scheme)}
            className="w-full h-10 px-3.5 rounded-md bg-[#1D4ED8] text-sm font-medium text-white inline-flex items-center justify-center gap-1.5 hover:bg-[#1E40AF] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
          >
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Apply to facade</span>
          </button>
        </div>
      </div>
    </div>
  );
}
