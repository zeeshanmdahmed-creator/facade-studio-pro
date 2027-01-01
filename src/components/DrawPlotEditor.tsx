import React, { useMemo, useRef, useState } from 'react';
import { BuildingGeometryConfig, PlotPoint, formatInches, polygonAreaSqFt } from '../lib/elevation';

/** v17.95 Draw Plot (Z, 1 Jan 2027): draw the outer floor-plan outline
 *  only, floor by floor, real X/Y feet-inches. The polygon drives the
 *  2D facade, slab, parapet, walls and every 3D view. */
interface Props {
  open: boolean; onClose: () => void;
  frontWidthFeet: number; depthFeet: number; upperFloors: number;
  geometry: BuildingGeometryConfig;
  onGeometryChange: (g: BuildingGeometryConfig) => void;
  onPlotSizeChange: (widthFeet: number, depthFeet: number) => void;
}
const inp = 'h-9 px-2 rounded-md bg-white border border-slate-300 text-xs font-mono tabular-nums focus:outline-none focus:border-[#1D4ED8]';
const btn = 'h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50';
const floorName = (i: number) => i === 0 ? 'Ground' : `${['', 'First', 'Second', 'Third', 'Fourth', 'Fifth'][i]} floor`;

export function DrawPlotEditor({ open, onClose, frontWidthFeet, depthFeet, upperFloors, geometry, onGeometryChange, onPlotSizeChange }: Props) {
  const [floor, setFloor] = useState(0);
  const [sel, setSel] = useState(0);
  const [ortho, setOrtho] = useState(true);
  const dragIdx = useRef<number | null>(null);
  const W = Math.round(frontWidthFeet * 12), D = Math.round(depthFeet * 12);
  const ov = geometry.floorOverrides[floor] ?? {};
  const pts: PlotPoint[] = useMemo(() => {
    if (ov.footprintShape === 'custom' && ov.plotPoints && ov.plotPoints.length >= 3) return ov.plotPoints;
    // Seed from existing notch/slant/rectangle so nothing jumps.
    if (ov.footprintShape === 'l-notch' || ov.footprintShape === 'slant-cut') {
      const nw = ov.notchWidthInches ?? 144, nd = ov.notchDepthInches ?? 120;
      return ov.footprintShape === 'slant-cut'
        ? [{ x: 0, z: 0 }, { x: W, z: 0 }, { x: W, z: D }, { x: nw, z: D }, { x: 0, z: D - nd }]
        : [{ x: 0, z: 0 }, { x: W, z: 0 }, { x: W, z: D }, { x: nw, z: D }, { x: nw, z: D - nd }, { x: 0, z: D - nd }];
    }
    return [{ x: 0, z: 0 }, { x: W, z: 0 }, { x: W, z: D }, { x: 0, z: D }];
  }, [ov, W, D]);
  if (!open) return null;
  const setPts = (next: PlotPoint[], target = floor) => onGeometryChange({
    ...geometry,
    floorOverrides: { ...geometry.floorOverrides, [target]: { ...(geometry.floorOverrides[target] ?? {}), footprintShape: 'custom', plotPoints: next, slabFollowsFootprint: true, showCutLabel: true } },
  });
  const toPlan = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const pad = 72;
    let x = ((e.clientX - r.left) / r.width) * (W + pad * 2) - pad;
    let z = ((e.clientY - r.top) / r.height) * (D + pad * 2) - pad;
    x = Math.min(W, Math.max(0, Math.round(x / 3) * 3));
    z = Math.min(D, Math.max(0, Math.round(z / 3) * 3));
    return { x, z };
  };
  const movePoint = (i: number, p: PlotPoint) => {
    const next = pts.map((q) => ({ ...q }));
    if (ortho) { // keep neighbours' shared axis: snap to neighbour x/z within 12"
      const prev = pts[(i - 1 + pts.length) % pts.length], nxt = pts[(i + 1) % pts.length];
      if (Math.abs(p.x - prev.x) <= 12) p.x = prev.x;
      if (Math.abs(p.x - nxt.x) <= 12) p.x = nxt.x;
      if (Math.abs(p.z - prev.z) <= 12) p.z = prev.z;
      if (Math.abs(p.z - nxt.z) <= 12) p.z = nxt.z;
    }
    next[i] = p; setPts(next);
  };
  const addPoint = () => { // split longest edge at midpoint
    let bi = 0, bl = -1;
    pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; const l = Math.hypot(b.x - a.x, b.z - a.z); if (l > bl) { bl = l; bi = i; } });
    const a = pts[bi], b = pts[(bi + 1) % pts.length];
    const next = [...pts]; next.splice(bi + 1, 0, { x: Math.round((a.x + b.x) / 2 / 3) * 3, z: Math.round((a.z + b.z) / 2 / 3) * 3 });
    setSel(bi + 1); setPts(next);
  };
  const removePoint = () => { if (pts.length <= 3) return; const next = pts.filter((_, i) => i !== sel); setSel(0); setPts(next); };
  const preset = (kind: 'rectangle' | 'l' | 'slant' | 'yousuf') => {
    if (kind === 'rectangle') setPts([{ x: 0, z: 0 }, { x: W, z: 0 }, { x: W, z: D }, { x: 0, z: D }]);
    if (kind === 'l') setPts([{ x: 0, z: 0 }, { x: W, z: 0 }, { x: W, z: D }, { x: Math.round(W * 0.44), z: D }, { x: Math.round(W * 0.44), z: Math.round(D * 0.67) }, { x: 0, z: Math.round(D * 0.67) }]);
    if (kind === 'slant') setPts([{ x: 0, z: 0 }, { x: W, z: 0 }, { x: W, z: D }, { x: Math.round(W * 0.4), z: D }, { x: 0, z: Math.round(D * 0.63) }]);
    if (kind === 'yousuf') { // 33x30, GF slant SW 13x11, FF L-notch SW 14'6x10
      onPlotSizeChange(33, 30);
      const gf = [{ x: 0, z: 0 }, { x: 396, z: 0 }, { x: 396, z: 360 }, { x: 156, z: 360 }, { x: 0, z: 228 }];
      const ff = [{ x: 0, z: 0 }, { x: 396, z: 0 }, { x: 396, z: 360 }, { x: 174, z: 360 }, { x: 174, z: 240 }, { x: 0, z: 240 }];
      const fo = { ...geometry.floorOverrides };
      fo[0] = { ...(fo[0] ?? {}), footprintShape: 'custom', plotPoints: gf, slabFollowsFootprint: true };
      fo[1] = { ...(fo[1] ?? {}), footprintShape: 'custom', plotPoints: ff, slabFollowsFootprint: true };
      onGeometryChange({ ...geometry, floorOverrides: fo });
    }
  };
  const segLen = (i: number) => { const a = pts[i], b = pts[(i + 1) % pts.length]; return Math.round(Math.hypot(b.x - a.x, b.z - a.z)); };
  const setSegLen = (i: number, len: number) => { // move end point along segment direction
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const cur = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    movePoint((i + 1) % pts.length, { x: Math.min(W, Math.max(0, Math.round(a.x + (b.x - a.x) / cur * len))), z: Math.min(D, Math.max(0, Math.round(a.z + (b.z - a.z) / cur * len))) });
  };
  const pad = 72;
  return (
    <div className="fixed inset-0 z-[80] bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-label="Draw Plot editor">
      <div className="bg-white w-full max-w-3xl max-h-[94dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl shadow-2xl">
        <div className="sticky top-0 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-2 z-10">
          <div><h2 className="text-base font-bold text-slate-900">Draw Plot</h2>
            <p className="text-[11px] text-slate-500">Draw outer outline only, floor by floor · drag ● points · 2D + 3D follow exactly · gap stays empty</p></div>
          <button type="button" className={btn} onClick={onClose} aria-label="Close Draw Plot">Done</button>
        </div>
        <div className="p-4 space-y-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Floor">
            {Array.from({ length: upperFloors + 1 }, (_, i) => (
              <button key={i} type="button" aria-pressed={floor === i} onClick={() => { setFloor(i); setSel(0); }}
                className={`h-9 px-3 rounded-md text-xs font-bold ${floor === i ? 'bg-[#1D4ED8] text-white' : 'bg-slate-100 text-slate-700'}`}>{floorName(i)}</button>
            ))}
            <span className="ml-auto text-xs font-mono text-slate-600 self-center">{formatInches(W)} × {formatInches(D)} · {Math.round(polygonAreaSqFt(pts))} sq ft plate</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label className="text-[11px] font-medium text-slate-600">Plot width X (ft)<input aria-label="Plot width feet" type="number" className={`${inp} w-full mt-1`} value={frontWidthFeet} min={10} max={100} onChange={(e) => onPlotSizeChange(Math.min(100, Math.max(10, Number(e.target.value) || frontWidthFeet)), depthFeet)} /></label>
            <label className="text-[11px] font-medium text-slate-600">Plot depth Y (ft)<input aria-label="Plot depth feet" type="number" className={`${inp} w-full mt-1`} value={depthFeet} min={10} max={100} onChange={(e) => onPlotSizeChange(frontWidthFeet, Math.min(100, Math.max(10, Number(e.target.value) || depthFeet)))} /></label>
            <button type="button" className={`${btn} self-end`} disabled={floor >= upperFloors} onClick={() => setPts(pts.map((q) => ({ ...q })), floor + 1)}>Copy shape ↑ up</button>
            <button type="button" className={`${btn} self-end`} disabled={floor <= 0} onClick={() => setPts(pts.map((q) => ({ ...q })), floor - 1)}>Copy shape ↓ down</button>
          </div>
          <svg viewBox={`${-pad} ${-pad} ${W + pad * 2} ${D + pad * 2}`} className="w-full max-h-[46dvh] rounded-xl border border-slate-300 bg-[#F8FAFC] touch-none select-none"
            role="img" aria-label="Top view plot outline editor"
            onPointerMove={(e) => { if (dragIdx.current !== null) movePoint(dragIdx.current, toPlan(e)); }}
            onPointerUp={() => { dragIdx.current = null; }} onPointerLeave={() => { dragIdx.current = null; }}>
            {Array.from({ length: Math.floor(W / 60) + 1 }, (_, i) => <line key={`v${i}`} x1={i * 60} y1={0} x2={i * 60} y2={D} stroke="#E2E8F0" strokeWidth={1.5} />)}
            {Array.from({ length: Math.floor(D / 60) + 1 }, (_, i) => <line key={`h${i}`} x1={0} y1={i * 60} x2={W} y2={i * 60} stroke="#E2E8F0" strokeWidth={1.5} />)}
            <rect x={0} y={0} width={W} height={D} fill="#FEF2F2" stroke="#FCA5A5" strokeDasharray="7 5" strokeWidth={2} />
            <polygon points={pts.map((q) => `${q.x},${q.z}`).join(' ')} fill="#E7DFCE" stroke="#1E293B" strokeWidth={4} strokeLinejoin="round" />
            {pts.map((a, i) => { const b = pts[(i + 1) % pts.length]; const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
              return <text key={`d${i}`} x={mx} y={mz - 8} textAnchor="middle" fontSize={Math.max(15, W / 22)} fontWeight={700} fill="#1D4ED8" stroke="#fff" strokeWidth={3} paintOrder="stroke">{formatInches(segLen(i))}</text>; })}
            {pts.map((q, i) => (
              <circle key={i} cx={q.x} cy={q.z} r={sel === i ? 12 : 10} fill={sel === i ? '#DC2626' : '#1D4ED8'} stroke="#fff" strokeWidth={4}
                style={{ cursor: 'grab' }} aria-label={`Point ${i + 1}`}
                onPointerDown={(e) => { e.preventDefault(); setSel(i); dragIdx.current = i; }} />
            ))}
            <text x={W / 2} y={-34} textAnchor="middle" fontSize={19} fill="#64748B">REAR (north)</text>
            <text x={W / 2} y={D + 44} textAnchor="middle" fontSize={19} fontWeight={800} fill="#1E293B">FRONT (south) · {formatInches(W)}</text>
            <text x={-40} y={D / 2} textAnchor="middle" fontSize={19} fill="#64748B" transform={`rotate(-90 -40 ${D / 2})`}>LEFT · {formatInches(D)}</text>
          </svg>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={btn} onClick={addPoint}>+ Add point</button>
            <button type="button" className={btn} onClick={removePoint} disabled={pts.length <= 3}>− Remove point {sel + 1}</button>
            <label className={`${btn} inline-flex items-center gap-2 cursor-pointer`}><input type="checkbox" className="h-4 w-4 accent-[#1D4ED8]" checked={ortho} onChange={(e) => setOrtho(e.target.checked)} /> Orthogonal snap</label>
            <span className="w-2" />
            <button type="button" className={btn} onClick={() => preset('rectangle')}>Rectangle</button>
            <button type="button" className={btn} onClick={() => preset('l')}>L-Shape</button>
            <button type="button" className={btn} onClick={() => preset('slant')}>Slant</button>
            <button type="button" className={`${btn} !border-blue-300 !text-[#1D4ED8]`} onClick={() => preset('yousuf')}>Yousuf 33×30 example</button>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-600 mb-1.5">Segment dimensions (feet-inches) — type exact length, end point moves</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {pts.map((a, i) => { const len = segLen(i); const f = Math.floor(len / 12), inch = len % 12;
                return (<div key={i} className={`rounded-md border p-2 ${sel === i ? 'border-red-300 bg-red-50/50' : 'border-slate-200'}`}>
                  <button type="button" className="text-[11px] font-bold text-slate-700" onClick={() => setSel(i)}>Edge {i + 1}→{((i + 1) % pts.length) + 1} · {formatInches(len)}</button>
                  <div className="grid grid-cols-2 gap-1 mt-1">
                    <input aria-label={`Edge ${i + 1} feet`} type="number" className={inp} value={f} min={0} max={100} onChange={(e) => setSegLen(i, (Number(e.target.value) || 0) * 12 + inch)} />
                    <input aria-label={`Edge ${i + 1} inches`} type="number" className={inp} value={inch} min={0} max={11} onChange={(e) => setSegLen(i, f * 12 + Math.min(11, Number(e.target.value) || 0))} />
                  </div></div>); })}
            </div>
          </div>
          <p className="text-[11px] text-slate-500">Point {sel + 1}: X {formatInches(pts[sel]?.x ?? 0)} · Y {formatInches(pts[sel]?.z ?? 0)} from rear-left. Autosaves with project, share/export keep shape, Undo (Ctrl+Z) works. Slab + parapet follow this outline — no slab over the cut.</p>
        </div>
      </div>
    </div>
  );
}
