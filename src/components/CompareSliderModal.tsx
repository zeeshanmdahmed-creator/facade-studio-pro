import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useModalA11y } from './modalA11y';

/**
 * Before/after compare slider (v17.14): Opt A vs Opt B (or any two
 * captures). Drag the divider; labels stay pinned to each side.
 */
export function CompareSliderModal({
  beforeUrl, afterUrl, beforeLabel, afterLabel,
  onCaptureBefore, onCaptureAfter, onClose,
}: {
  beforeUrl: string | null;
  afterUrl: string | null;
  beforeLabel: string;
  afterLabel: string;
  onCaptureBefore: () => void;
  onCaptureAfter: () => void;
  onClose: () => void;
}) {
  const dialogRef = useModalA11y(true, onClose);
  const [pos, setPos] = useState(50);
  const boxRef = useRef<HTMLDivElement>(null);
  const move = (clientX: number) => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r) return;
    setPos(Math.min(98, Math.max(2, ((clientX - r.left) / r.width) * 100)));
  };
  return (
    <div ref={dialogRef} className="fixed inset-0 z-[70] bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog" aria-modal="true" aria-label="Before after compare slider" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl max-w-4xl w-full p-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-900">Compare — before / after</h2>
          <button type="button" aria-label="Close compare" onClick={onClose}
            className="h-8 w-8 inline-flex items-center justify-center rounded-md hover:bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div ref={boxRef} data-compare-slider="true"
          className="relative w-full aspect-[16/10] bg-slate-100 rounded-lg overflow-hidden select-none touch-none cursor-ew-resize"
          onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); move(e.clientX); }}
          onPointerMove={(e) => { if (e.buttons) move(e.clientX); }}>
          {afterUrl
            ? <img src={afterUrl} alt={afterLabel} className="absolute inset-0 w-full h-full object-contain" draggable={false} />
            : <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-500">Capture the after view</div>}
          {beforeUrl && (
            <img src={beforeUrl} alt={beforeLabel} draggable={false}
              className="absolute inset-0 w-full h-full object-contain"
              style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
          )}
          <div className="absolute top-0 bottom-0 w-0.5 bg-[#1D4ED8]" style={{ left: `${pos}%` }}>
            <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-[#1D4ED8] text-white text-xs flex items-center justify-center shadow">↔</div>
          </div>
          <span className="absolute top-2 left-2 text-[11px] font-semibold bg-black/55 text-white px-2 py-0.5 rounded">{beforeLabel}</span>
          <span className="absolute top-2 right-2 text-[11px] font-semibold bg-black/55 text-white px-2 py-0.5 rounded">{afterLabel}</span>
        </div>
        <input aria-label="Compare divider" type="range" min={2} max={98} value={Math.round(pos)}
          onChange={(e) => setPos(Number(e.target.value))} className="w-full mt-3" />
        <div className="flex flex-wrap gap-2 mt-2">
          <button type="button" onClick={onCaptureBefore}
            className="h-8 px-3 rounded-md bg-slate-900 text-white text-xs font-semibold">
            Capture current as {beforeLabel}
          </button>
          <button type="button" onClick={onCaptureAfter}
            className="h-8 px-3 rounded-md bg-[#1D4ED8] text-white text-xs font-semibold">
            Capture current as {afterLabel}
          </button>
          <span className="text-[11px] text-slate-500 self-center">
            Tip: capture Opt A, close, switch to Opt B, reopen and capture Opt B.
          </span>
        </div>
      </div>
    </div>
  );
}
