/**
 * Stage 12 UI — own implementation. Plan<->elevation link + room
 * labels/areas, templates gallery, command palette, autosave versions,
 * watermark/share read-only link, auth/Razorpay prepare (disabled).
 * Canvas/background untouched: these are panels/modals/overlays only.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FacadeElement, FacadeSide } from '../lib/elements';
import { STARTER_PRESETS, PresetId } from '../lib/presets';
import { UserPreset } from '../lib/customSaves';
import {
  AutosaveVersion, PRICING_TIERS, RoomSpec, getMoneyConfig, roomAreaSqFt,
} from '../lib/stage12';

const SIDE_LABEL: Record<FacadeSide, string> = {
  front: 'Front', left: 'Left Side', right: 'Right Side', rear: 'Rear',
};
const btn = 'h-8 px-2.5 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap';
const primaryBtn = 'h-8 px-3 rounded-md bg-[#1D4ED8] text-white text-[11px] font-semibold hover:bg-[#1E40AF] whitespace-nowrap disabled:opacity-50';

function ModalShell(props: {
  title: string; onClose: () => void; wide?: boolean; children: React.ReactNode;
}) {
  const { title, onClose, wide, children } = props;
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-[70] flex items-start sm:items-center justify-center bg-slate-900/45 backdrop-blur-[1px] p-3 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className={`w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} rounded-xl border border-slate-200 bg-white shadow-2xl my-auto`}>
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 rounded-t-xl">
          <h2 className="text-[13px] font-semibold text-slate-900">{title}</h2>
          <button type="button" className={btn} onClick={onClose} aria-label="Close">Close</button>
        </div>
        <div className="px-4 py-3 max-h-[78dvh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

/* ---------------- Plan strip: plan <-> elevation link + rooms ---------------- */
export function PlanLinkPanel(props: {
  sideWidthsFeet: Record<FacadeSide, number>;
  activeSide: FacadeSide;
  elements: FacadeElement[];
  selectedId: string | null;
  upperFloors: number;
  rooms: RoomSpec[];
  readOnly: boolean;
  onSwitchSide: (s: FacadeSide) => void;
  onSelectElement: (id: string, side: FacadeSide) => void;
  onRoomsChange: (rooms: RoomSpec[]) => void;
}) {
  const [open, setOpen] = useState(false); // closed by default: canvas keeps full height (v17.3 wider canvas)
  const [floor, setFloor] = useState(0);
  const W = props.sideWidthsFeet.front;
  const D = props.sideWidthsFeet.left;
  const plotArea = Math.round(W * D);
  const activeFloor = Math.min(floor, props.upperFloors);
  const floorRooms = props.rooms.filter((r) => r.floor === activeFloor);
  const roomsArea = Math.round(floorRooms.reduce((a, r) => a + roomAreaSqFt(r), 0));
  const totalRoomsArea = Math.round(props.rooms.reduce((a, r) => a + roomAreaSqFt(r), 0));
  // Shelf-pack room rects inside the plan (schematic layout, exact areas).
  const packed = useMemo(() => {
    let x = 0, y = 0, rowH = 0;
    return floorRooms.map((r) => {
      const w = Math.min(r.widthFt, W), d = Math.min(r.depthFt, D);
      if (x + w > W && x > 0) { x = 0; y += rowH; rowH = 0; }
      const rect = { r, x, y, w, d: Math.min(d, Math.max(0, D - y)) };
      x += w; rowH = Math.max(rowH, d);
      return rect;
    });
  }, [floorRooms, W, D]);
  const vbW = 320, vbH = Math.max(90, Math.min(190, (320 * D) / Math.max(1, W)));
  const sx = vbW / W, sy = vbH / D;
  const wallEls = (side: FacadeSide) => props.elements.filter((e) => (e.side ?? 'front') === side);
  const dot = (side: FacadeSide, e: FacadeElement) => {
    const along = (e.xInches + e.widthInches / 2) / 12;
    const sideW = props.sideWidthsFeet[side];
    const t = Math.max(0, Math.min(1, along / Math.max(1, sideW)));
    // Outside-view convention: left side front corner at right edge.
    const p = side === 'front' ? { x: t * vbW, y: vbH }
      : side === 'rear' ? { x: (1 - t) * vbW, y: 0 }
      : side === 'left' ? { x: 0, y: t * vbH }
      : { x: vbW, y: (1 - t) * vbH };
    const sel = e.id === props.selectedId;
    return (
      <circle key={e.id} cx={p.x} cy={p.y} r={sel ? 5 : 3.5}
        fill={sel ? '#DC2626' : '#1D4ED8'} stroke="#fff" strokeWidth={1.2}
        style={{ cursor: 'pointer' }}
        onClick={(ev) => { ev.stopPropagation(); props.onSelectElement(e.id, side); }}>
        <title>{`${e.label} — ${SIDE_LABEL[side]}`}</title>
      </circle>
    );
  };
  const wall = (side: FacadeSide, x1: number, y1: number, x2: number, y2: number) => (
    <line key={side} x1={x1} y1={y1} x2={x2} y2={y2}
      stroke={props.activeSide === side ? '#1D4ED8' : '#334155'}
      strokeWidth={props.activeSide === side ? 5 : 3} strokeLinecap="round"
      style={{ cursor: 'pointer' }} onClick={() => props.onSwitchSide(side)}>
      <title>{`Open ${SIDE_LABEL[side]} elevation`}</title>
    </line>
  );
  const patchRoom = (id: string, patch: Partial<RoomSpec>) =>
    props.onRoomsChange(props.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <section
      aria-label="Plan and rooms"
      className="shrink-0 border-b border-slate-200/90 bg-slate-50/90 px-3 py-1"
    >
      <div className="flex items-center gap-2.5 min-h-[24px]">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="h-6 px-2 rounded border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 inline-flex items-center gap-1 transition-colors whitespace-nowrap"
        >
          <span>Plan ↔ Elevation</span>
          <span className="text-[10px] text-slate-400" aria-hidden="true">{open ? '▾' : '▸'}</span>
        </button>
        <span className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
          Plot {W}′ × {D}′ · <strong className="font-semibold text-slate-700">{plotArea} sq ft</strong>
          {totalRoomsArea > 0 && (
            <span className="hidden sm:inline text-slate-400"> · {totalRoomsArea} sq ft planned</span>
          )}
        </span>
        {open && (
          <div className="ml-auto inline-flex items-center rounded-md bg-slate-200/75 p-0.5" role="group" aria-label="Room floor">
            {Array.from({ length: props.upperFloors + 1 }, (_, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={activeFloor === i}
                onClick={() => setFloor(i)}
                className={`h-6 px-2 rounded text-[10.5px] font-medium transition-all whitespace-nowrap ${
                  activeFloor === i
                    ? 'bg-white text-[#1D4ED8] shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {i === 0 ? 'Ground' : `F${i}`}
              </button>
            ))}
          </div>
        )}
      </div>
      {open && (
        <div className="mt-2 pt-2 border-t border-slate-200/80 flex flex-col md:flex-row gap-3 pb-1.5">
          <div className="w-full md:w-[330px] shrink-0">
            <svg
              viewBox={`-14 -16 ${vbW + 28} ${vbH + 34}`}
              className="w-full bg-white rounded-md border border-slate-200/80 p-1"
              role="img"
              aria-label={`Plan ${W} by ${D} feet, ${SIDE_LABEL[props.activeSide]} elevation active`}
            >
              {packed.map(({ r, x, y, w, d }) => (
                <g key={r.id}>
                  <rect x={x * sx} y={y * sy} width={w * sx} height={d * sy} fill="#EFF6FF" stroke="#BFDBFE" />
                  {w * sx > 44 && d * sy > 22 && (
                    <>
                      <text x={(x + w / 2) * sx} y={(y + d / 2) * sy - 2} textAnchor="middle" fontSize={10} fill="#1E3A8A" fontWeight={600}>{r.name}</text>
                      <text x={(x + w / 2) * sx} y={(y + d / 2) * sy + 10} textAnchor="middle" fontSize={9} fill="#475569">{r.widthFt}′×{r.depthFt}′ · {roomAreaSqFt(r)} sq ft</text>
                    </>
                  )}
                </g>
              ))}
              {wall('rear', 0, 0, vbW, 0)}{wall('front', 0, vbH, vbW, vbH)}
              {wall('left', 0, 0, 0, vbH)}{wall('right', vbW, 0, vbW, vbH)}
              {(['front', 'left', 'right', 'rear'] as FacadeSide[]).flatMap((s) => wallEls(s).map((e) => dot(s, e)))}
              <text x={vbW / 2} y={vbH + 14} textAnchor="middle" fontSize={9.5} fill="#334155">FRONT · {W}′</text>
              <text x={vbW / 2} y={-5} textAnchor="middle" fontSize={9.5} fill="#334155">REAR</text>
              <text x={-4} y={vbH / 2} textAnchor="middle" fontSize={9.5} fill="#334155" transform={`rotate(-90 -4 ${vbH / 2})`}>LEFT · {D}′</text>
              <text x={vbW + 4} y={vbH / 2} textAnchor="middle" fontSize={9.5} fill="#334155" transform={`rotate(90 ${vbW + 4} ${vbH / 2})`}>RIGHT</text>
            </svg>
            <p className="mt-1 text-[10px] text-slate-400">
              Click a wall to switch elevation · click a dot to select element
            </p>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[11px] text-slate-600 mb-1.5">
              {activeFloor === 0 ? 'Ground' : `Floor ${activeFloor}`} rooms: <b>{roomsArea} sq ft</b> / {plotArea} sq ft plot
              {' '}· total <b>{totalRoomsArea} sq ft</b>
            </div>
            <ul className="space-y-1">
              {floorRooms.map((r) => (
                <li key={r.id} className="flex items-center gap-1.5 text-[11px]">
                  <input aria-label="Room name" value={r.name} disabled={props.readOnly}
                    onChange={(e) => patchRoom(r.id, { name: e.target.value })}
                    className="w-28 h-7 px-1.5 rounded border border-slate-200 bg-white" />
                  <input aria-label={`${r.name} width feet`} type="number" min={1} max={200} value={r.widthFt} disabled={props.readOnly}
                    onChange={(e) => patchRoom(r.id, { widthFt: Math.max(0.5, Number(e.target.value) || 0.5) })}
                    className="w-14 h-7 px-1.5 rounded border border-slate-200 bg-white font-mono" />
                  <span className="text-slate-400">×</span>
                  <input aria-label={`${r.name} depth feet`} type="number" min={1} max={200} value={r.depthFt} disabled={props.readOnly}
                    onChange={(e) => patchRoom(r.id, { depthFt: Math.max(0.5, Number(e.target.value) || 0.5) })}
                    className="w-14 h-7 px-1.5 rounded border border-slate-200 bg-white font-mono" />
                  <span className="text-slate-500 font-mono text-[10.5px]">ft = <b className="text-slate-700">{roomAreaSqFt(r)} sq ft</b></span>
                  {!props.readOnly && (
                    <button type="button" className="h-7 w-7 rounded border border-slate-200 bg-white text-slate-400 hover:text-rose-600 hover:border-rose-200" aria-label={`Remove ${r.name}`}
                      onClick={() => props.onRoomsChange(props.rooms.filter((x) => x.id !== r.id))}>✕</button>
                  )}
                </li>
              ))}
            </ul>
            {!props.readOnly && (
              <button type="button" className={`${btn} mt-2 h-7`}
                onClick={() => props.onRoomsChange([...props.rooms, {
                  id: `r-${Date.now().toString(36)}`, name: 'Room', widthFt: 10, depthFt: 12, floor: activeFloor,
                }])}>+ Add room</button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/* ---------------- Command palette + shortcuts ---------------- */
export interface PaletteCommand { id: string; label: string; hint?: string; run: () => void; }
export function CommandPalette(props: { commands: PaletteCommand[]; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { inputRef.current?.focus(); }, []);
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return props.commands;
    return props.commands.filter((c) => c.label.toLowerCase().includes(needle));
  }, [q, props.commands]);
  useEffect(() => { setIdx(0); }, [q]);
  return (
    <ModalShell title="Command palette — Ctrl/⌘ K" onClose={props.onClose}>
      <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)}
        aria-label="Search commands" placeholder="Type a command… (export, templates, share, 3D…)"
        className="w-full h-9 px-3 rounded-md border border-slate-300 text-sm"
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(filtered.length - 1, i + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
          else if (e.key === 'Enter' && filtered[idx]) { props.onClose(); filtered[idx].run(); }
        }} />
      <ul className="mt-2 max-h-[50dvh] overflow-y-auto" role="listbox" aria-label="Commands">
        {filtered.map((c, i) => (
          <li key={c.id}>
            <button type="button" role="option" aria-selected={i === idx}
              onMouseEnter={() => setIdx(i)}
              onClick={() => { props.onClose(); c.run(); }}
              className={`w-full flex justify-between gap-3 px-3 py-2 rounded-md text-left text-[13px] ${i === idx ? 'bg-[#EFF6FF] text-[#1D4ED8]' : 'text-slate-700 hover:bg-slate-50'}`}>
              <span>{c.label}</span>{c.hint && <kbd className="text-[11px] text-slate-400">{c.hint}</kbd>}
            </button>
          </li>
        ))}
        {filtered.length === 0 && <li className="px-3 py-2 text-[13px] text-slate-500">No command matches “{q}”.</li>}
      </ul>
      <p className="mt-2 text-[11px] text-slate-500">
        Shortcuts: Ctrl/⌘K palette · Ctrl/⌘S save project · Ctrl/⌘Z undo · Ctrl/⌘Y redo ·
        Ctrl/⌘D duplicate · Delete · arrows nudge 1″ (Shift 6″) · Alt+1–4 Front/Left/Right/Rear · Esc close/clear
      </p>
    </ModalShell>
  );
}

/* ---------------- Templates gallery ---------------- */
export function TemplatesGallery(props: {
  userPresets: UserPreset[];
  onApplyStarter: (id: PresetId) => void;
  onApplyUser: (id: string) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const [floors, setFloors] = useState<number | null>(null);
  const list = STARTER_PRESETS.filter((p) =>
    (floors === null || p.upperFloors === floors) &&
    (`${p.name} ${p.subtitle}`.toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <ModalShell title={`Templates gallery — ${STARTER_PRESETS.length} starter designs`} wide onClose={props.onClose}>
      <div className="flex gap-2 flex-wrap items-center">
        <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search templates"
          placeholder="Search templates…" className="h-8 px-2.5 rounded-md border border-slate-300 text-[13px] flex-1 min-w-[160px]" />
        {[null, 0, 1, 2, 3, 4, 5].map((f) => (
          <button key={String(f)} type="button" aria-pressed={floors === f} onClick={() => setFloors(f)}
            className={floors === f ? primaryBtn : btn}>{f === null ? 'All' : `G+${f}`}</button>
        ))}
      </div>
      {(['Hero Presets', 'Built-in presets'] as const).map((cat) => {
        const group = list.filter((p) => cat === 'Hero Presets' ? p.category === 'Hero Presets' : p.category !== 'Hero Presets');
        if (!group.length) return null;
        return (
        <section key={cat} aria-label={cat}>
          <h3 className="mt-4 text-[12px] font-semibold text-slate-900">{cat} <span className="text-slate-400 font-normal">({group.length})</span></h3>
      <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
        {group.map((p) => (
          <button key={p.id} type="button" onClick={() => { props.onClose(); props.onApplyStarter(p.id); }}
            className="text-left rounded-lg border border-slate-200 hover:border-[#1D4ED8] hover:shadow-sm p-2.5 bg-white"
            aria-label={`Load template ${p.name}`}>
            <span className="flex gap-1 mb-2" aria-hidden="true">
              {p.swatches.map((s) => (
                <span key={s} className="h-8 flex-1 rounded border border-slate-200" style={{ background: s }} />
              ))}
            </span>
            <span className="block text-[12px] font-semibold text-slate-900">{p.name}</span>
            <span className="block text-[11px] text-slate-500">{p.subtitle} · G+{p.upperFloors}</span>
          </button>
        ))}
      </div>
        </section>
        );
      })}
      {list.length === 0 && <p className="mt-3 text-[13px] text-slate-500">No template matches.</p>}
      {props.userPresets.length > 0 && (
        <>
          <h3 className="mt-4 text-[12px] font-semibold text-slate-900">My saved templates</h3>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {props.userPresets.map((u) => (
              <button key={u.id} type="button" className={btn}
                onClick={() => { props.onClose(); props.onApplyUser(u.id); }}>{u.name}</button>
            ))}
          </div>
        </>
      )}
      <p className="mt-3 text-[11px] text-slate-500">Loading a template replaces the active option — you get a confirm first if elements are placed, and Ctrl/⌘Z undoes it.</p>
    </ModalShell>
  );
}

/* ---------------- Autosave versions ---------------- */
export function VersionsModal(props: {
  versions: AutosaveVersion[]; autosavedAt: number | null;
  onSaveNow: () => void; onRestore: (v: AutosaveVersion) => void;
  onDelete: (id: string) => void; onClose: () => void;
}) {
  return (
    <ModalShell title="Autosave & versions (this browser only)" onClose={props.onClose}>
      <p className="text-[12px] text-slate-600">
        Your work autosaves to this browser as you edit
        {props.autosavedAt ? <> — last saved <b>{new Date(props.autosavedAt).toLocaleTimeString()}</b></> : null}.
        A version snapshot is kept automatically (newest 12, duplicates skipped) so you can roll back.
        Nothing leaves this device; cloud versions need the future account (see Money).
      </p>
      <button type="button" className={`${primaryBtn} mt-2`} onClick={props.onSaveNow}>Save version now</button>
      <ul className="mt-3 space-y-1.5">
        {props.versions.map((v) => (
          <li key={v.id} className="flex items-center gap-2 rounded-md border border-slate-200 px-2.5 py-2 text-[12px]">
            <span className="flex-1 min-w-0">
              <b>{v.label}</b><br />
              <span className="text-slate-500">
                {new Date(v.createdAt).toLocaleString()} · G+{v.slot.upperFloors} · {v.slot.plotWidthFeet}′ front · {v.slot.elements.length} elements
              </span>
            </span>
            <button type="button" className={btn} onClick={() => props.onRestore(v)}>Restore</button>
            <button type="button" className={btn} aria-label="Delete version" onClick={() => props.onDelete(v.id)}>✕</button>
          </li>
        ))}
        {props.versions.length === 0 && <li className="text-[12px] text-slate-500">No versions yet — edit the design or press “Save version now”.</li>}
      </ul>
    </ModalShell>
  );
}

/* ---------------- Share read-only + watermark ---------------- */
export function ShareModal(props: {
  shareUrl: string; watermark: boolean;
  onWatermarkChange: (v: boolean) => void;
  onDownloadWatermarkedPng: () => void; onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const long = props.shareUrl.length > 8000;
  return (
    <ModalShell title="Share read-only link (no account, no server)" onClose={props.onClose}>
      <p className="text-[12px] text-slate-600">
        The design travels inside the link itself. Whoever opens it sees it <b>read-only</b> —
        their edits are blocked and your saved work in this browser is not overwritten.
        Honest limit: big designs make long links ({props.shareUrl.length.toLocaleString()} characters)
        {long ? ' — some chat apps may truncate this one; send the project file instead.' : '.'}
      </p>
      <label className="mt-3 flex items-center gap-2 text-[13px] text-slate-800">
        <input type="checkbox" checked={props.watermark}
          onChange={(e) => props.onWatermarkChange(e.target.checked)} />
        Watermark the shared view (diagonal “Facade Studio — preview”)
      </label>
      <div className="mt-3 flex gap-2">
        <input readOnly value={props.shareUrl} aria-label="Read-only share link"
          className="flex-1 h-8 px-2 rounded-md border border-slate-300 text-[11px]" onFocus={(e) => e.target.select()} />
        <button type="button" className={primaryBtn} onClick={async () => {
          try { await navigator.clipboard.writeText(props.shareUrl); setCopied(true); }
          catch { setCopied(false); }
        }}>{copied ? 'Copied ✓' : 'Copy link'}</button>
      </div>
      <div className="mt-3 flex gap-2 flex-wrap">
        <a className={btn + ' inline-flex items-center'} href={props.shareUrl} target="_blank" rel="noreferrer">Open preview</a>
        <button type="button" className={btn} onClick={props.onDownloadWatermarkedPng}>
          Download watermarked PNG
        </button>
      </div>
      <p className="mt-2 text-[11px] text-slate-500">Normal PNG/SVG/PDF exports stay clean — watermark applies only to this share view and the watermarked PNG above.</p>
    </ModalShell>
  );
}

export function WatermarkOverlay({ text }: { text: string }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-hidden flex items-center justify-center">
      <span className="rotate-[-24deg] text-[clamp(20px,5vw,54px)] font-bold tracking-wide text-slate-900/15 whitespace-nowrap select-none">
        {text}
      </span>
    </div>
  );
}

/* ---------------- Money prepare (disabled) ---------------- */
export function MoneyModal(props: { onClose: () => void }) {
  const cfg = getMoneyConfig();
  return (
    <ModalShell title="Pro & payments — prepared, NOT switched on" wide onClose={props.onClose}>
      <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] text-amber-900" role="note">
        <b>Disabled on purpose.</b> No signup, no checkout, no charge can happen today.
        Switching this on needs <b>your own</b> accounts (checklist below) — nobody else can create them for you.
      </div>
      <div className="mt-3 grid sm:grid-cols-2 gap-3">
        {PRICING_TIERS.map((t) => (
          <div key={t.id} className="rounded-lg border border-slate-200 p-3">
            <div className="text-[13px] font-semibold text-slate-900">{t.name}</div>
            <div className="text-[12px] text-slate-600">{t.priceLabel}</div>
            <ul className="mt-2 space-y-1 text-[12px] text-slate-700">
              {t.features.map((f) => <li key={f}>✓ {f}</li>)}
            </ul>
            <button type="button" disabled className={`${primaryBtn} mt-3 opacity-50 cursor-not-allowed`}
              aria-disabled="true" title="Needs your accounts first">
              {t.id === 'guest' ? 'You are on this now' : 'Subscribe — disabled'}
            </button>
          </div>
        ))}
      </div>
      <h3 className="mt-4 text-[12px] font-semibold text-slate-900">Your checklist to switch it on (free tiers first)</h3>
      <ol className="mt-1 list-decimal pl-5 space-y-1 text-[12px] text-slate-700">
        <li>Create a free <b>Supabase</b> project (auth + cloud projects). Copy Project URL + anon public key.</li>
        <li>Create a <b>Razorpay</b> account, stay in <b>Test Mode</b>, make one monthly Plan. Copy Key Id (rzp_test_…) + Plan Id. Never share the Key Secret in chat or code — it belongs on a server/webhook only.</li>
        <li>Decide the Pro price in ₹/month.</li>
        <li>Give Muse the public values above; they go in build env vars, then test checkout end-to-end in test mode before any live key.</li>
      </ol>
      <h3 className="mt-4 text-[12px] font-semibold text-slate-900">Config status (placeholders)</h3>
      <ul className="mt-1 space-y-1 text-[12px] font-mono text-slate-700">
        <li>auth provider: {cfg.authProvider} · supabase url: {cfg.supabaseUrl || '(empty)'} · anon key: {cfg.supabaseAnonKeyPresent ? 'present' : 'missing'}</li>
        <li>razorpay key id: {cfg.razorpayKeyIdPresent ? 'present' : 'missing'} · monthly plan: {cfg.razorpayPlanMonthly || '(empty)'} · yearly plan: {cfg.razorpayPlanYearly || '(empty)'}</li>
        <li>money enabled: {String(cfg.enabled)}</li>
      </ul>
      {cfg.missing.length > 0 && (
        <>
          <div className="mt-2 text-[12px] font-semibold text-slate-900">Still missing:</div>
          <ul className="list-disc pl-5 text-[12px] text-slate-700">
            {cfg.missing.map((m) => <li key={m}>{m}</li>)}
          </ul>
        </>
      )}
      <div className="mt-3 flex gap-2">
        <button type="button" disabled className={`${btn} opacity-50 cursor-not-allowed`} aria-disabled="true">Sign in — disabled</button>
        <button type="button" disabled className={`${btn} opacity-50 cursor-not-allowed`} aria-disabled="true">Razorpay checkout — disabled</button>
      </div>
    </ModalShell>
  );
}
