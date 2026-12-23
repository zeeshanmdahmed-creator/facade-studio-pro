import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  BringToFront,
  ChevronDown,
  ChevronUp,
  Group,
  Layers,
  SendToBack,
  Ungroup,
} from 'lucide-react';
import { AlignMode, ZOrderMode } from '../lib/cadTools';

interface Props {
  count: number;
  grouped: boolean;
  onAlign: (m: AlignMode) => void;
  onDistribute: (a: 'horizontal' | 'vertical') => void;
  onMatchSize: (d: 'width' | 'height' | 'both') => void;
  onStack: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onZOrder: (m: ZOrderMode) => void;
}

/**
 * Arrange tools (v17.8): compact icon section at the top of the right
 * inspector panel — never a floating ribbon over the canvas (the big
 * align bar ate canvas height on every element click).
 * AutoCAD/SketchUp style: icon grid, tooltips carry the full label.
 */
const iconBtn =
  'h-8 rounded-md border border-slate-200 bg-white text-slate-700 inline-flex items-center justify-center hover:bg-slate-50 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]';
const textBtn =
  'h-8 px-1 rounded-md border border-slate-200 bg-white text-[10px] font-semibold text-slate-700 inline-flex items-center justify-center gap-1 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] whitespace-nowrap';

export function CadSelectionToolbar(p: Props) {
  const multi = p.count >= 2;
  const dist = p.count >= 3;
  const align: Array<{ mode: AlignMode; label: string; Icon: typeof AlignStartVertical }> = [
    { mode: 'left', label: 'Align left', Icon: AlignStartVertical },
    { mode: 'center', label: 'Align centre', Icon: AlignCenterVertical },
    { mode: 'right', label: 'Align right', Icon: AlignEndVertical },
    { mode: 'top', label: 'Align top', Icon: AlignStartHorizontal },
    { mode: 'middle', label: 'Align middle', Icon: AlignCenterHorizontal },
    { mode: 'bottom', label: 'Align bottom', Icon: AlignEndHorizontal },
  ];
  return (
    <section
      className="shrink-0 border-b border-slate-200 bg-white px-3 py-2.5"
      role="toolbar"
      aria-label="Arrange selected elements"
      data-arrange-panel="right"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
          Arrange
        </h3>
        <span className="text-[11px] font-semibold text-slate-500">
          {p.count} selected{multi ? '' : ' · select 2+ to align'}
        </span>
      </div>

      <div className="mt-1.5 grid grid-cols-6 gap-1">
        {align.map(({ mode, label, Icon }) => (
          <button
            key={mode}
            type="button"
            className={iconBtn}
            disabled={!multi}
            title={label}
            aria-label={label}
            onClick={() => p.onAlign(mode)}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
          </button>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-4 gap-1">
        <button type="button" className={iconBtn} disabled={!dist} title="Distribute horizontally (3+ selected)" aria-label="Distribute horizontally" onClick={() => p.onDistribute('horizontal')}>
          <AlignHorizontalDistributeCenter className="w-4 h-4" aria-hidden="true" />
        </button>
        <button type="button" className={iconBtn} disabled={!dist} title="Distribute vertically (3+ selected)" aria-label="Distribute vertically" onClick={() => p.onDistribute('vertical')}>
          <AlignVerticalDistributeCenter className="w-4 h-4" aria-hidden="true" />
        </button>
        <button type="button" className={textBtn} disabled={!multi} title="Match width to last selected" aria-label="Match width to last selected" onClick={() => p.onMatchSize('width')}>
          Match W
        </button>
        <button type="button" className={textBtn} disabled={!multi} title="Match height to last selected" aria-label="Match height to last selected" onClick={() => p.onMatchSize('height')}>
          Match H
        </button>
      </div>

      <div className="mt-1 grid grid-cols-[1fr_1fr_2fr] gap-1">
        <button type="button" className={textBtn} title="Copy selected to every floor" aria-label="Copy selected to every floor" onClick={p.onStack}>
          <Layers className="w-3.5 h-3.5" aria-hidden="true" />Stack
        </button>
        {p.grouped ? (
          <button type="button" className={textBtn} title="Ungroup (Ctrl+Shift+G)" aria-label="Ungroup (Ctrl+Shift+G)" onClick={p.onUngroup}>
            <Ungroup className="w-3.5 h-3.5" aria-hidden="true" />Ungroup
          </button>
        ) : (
          <button type="button" className={textBtn} disabled={!multi} title="Group (Ctrl+G)" aria-label="Group (Ctrl+G)" onClick={p.onGroup}>
            <Group className="w-3.5 h-3.5" aria-hidden="true" />Group
          </button>
        )}
        <div className="grid grid-cols-4 gap-1" role="group" aria-label="Layer order">
          <button type="button" className={iconBtn} title="Bring to front (Shift+])" aria-label="Bring to front (Shift+])" onClick={() => p.onZOrder('front')}>
            <BringToFront className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button type="button" className={iconBtn} title="Bring forward (])" aria-label="Bring forward (])" onClick={() => p.onZOrder('forward')}>
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button type="button" className={iconBtn} title="Send backward ([)" aria-label="Send backward ([)" onClick={() => p.onZOrder('backward')}>
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button type="button" className={iconBtn} title="Send to back (Shift+[)" aria-label="Send to back (Shift+[)" onClick={() => p.onZOrder('back')}>
            <SendToBack className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
