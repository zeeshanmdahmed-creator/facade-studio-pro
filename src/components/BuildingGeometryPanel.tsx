import {
  BUILDING_GEOMETRY_TEMPLATES,
  BuildingGeometryConfig,
  BuildingGeometryTemplateId,
  FLOOR_ROLES,
  FOOTPRINT_SHAPES,
  FootprintShape,
  NOTCH_CORNERS,
  NotchCorner,
  FloorRole,
  SLAB_SOFFITS,
  SlabSoffitStyle,
  applyBuildingGeometryTemplate,
  computeElevationModel,
  footprintPolygon,
  formatInches,
  slabPolygon,
} from '../lib/elevation';

interface Props {
  frontWidthFeet?: number;
  depthFeet?: number;
  upperFloors: number;
  onUpperFloorsChange: (n: number) => void;
  geometry: BuildingGeometryConfig;
  onChange: (g: BuildingGeometryConfig) => void;
}

const inp =
  'w-full h-8 px-2 rounded-md bg-white border border-slate-300 text-xs font-mono tabular-nums focus:outline-none focus:border-[#1D4ED8]';
const lbl = 'block text-[11px] font-medium text-slate-600 mb-1';

function FeetInches({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const feet = Math.floor(value / 12);
  const inches = value % 12;
  const set = (f: number, i: number) =>
    onChange(Math.min(max, Math.max(min, Math.round(f) * 12 + Math.round(i))));
  return (
    <div>
      <span className={lbl}>
        {label} · {formatInches(value)}
      </span>
      <div className="grid grid-cols-2 gap-1">
        <input
          aria-label={`${label} feet`}
          type="number"
          className={inp}
          value={feet}
          min={Math.floor(min / 12)}
          max={Math.ceil(max / 12)}
          onChange={(e) => set(Number(e.target.value) || 0, inches)}
        />
        <input
          aria-label={`${label} inches`}
          type="number"
          className={inp}
          value={inches}
          min={0}
          max={11}
          onChange={(e) => set(feet, Number(e.target.value) || 0)}
        />
      </div>
    </div>
  );
}

function SignedInches({label,value,min,max,onChange,hint}:{label:string;value:number;min:number;max:number;onChange:(v:number)=>void;hint:string}) {
  return (<div><span className={lbl}>{label} · {value<0?`${-value}" cantilever`:value>0?`${value}" setback`:'flush'}</span>
  <input aria-label={label} type="number" className={inp} value={value} min={min} max={max}
    onChange={(e)=>onChange(Math.min(max,Math.max(min,Math.round(Number(e.target.value)||0))))} />
  <span className="block text-[10px] text-slate-400 mt-0.5">{hint}</span></div>);
}


/** v17.94 top-view footprint preview: drag the ● inner corner to size
 *  the notch/slant cut live. North (rear) up, Front (south) down. */
function FootprintMini({ geometry, upperFloors, floorIndex, frontWidthFeet, depthFeet, onPatch }: {
  geometry: BuildingGeometryConfig; upperFloors: number; floorIndex: number;
  frontWidthFeet: number; depthFeet: number;
  onPatch: (patch: Record<string, unknown>) => void;
}) {
  const model = computeElevationModel(frontWidthFeet, upperFloors, 18, geometry);
  const floor = model.floors[floorIndex];
  if (!floor || floor.footprintShape === 'rectangle' || floor.footprintShape === 'custom') return null;
  const W = frontWidthFeet * 12, D = depthFeet * 12;
  const poly = footprintPolygon(floor, D);
  const slab = slabPolygon(floor, model.floors[floorIndex + 1], D);
  const left = floor.notchCorner.endsWith('left');
  const front = floor.notchCorner.startsWith('front');
  const ix = left ? floor.notchWidthInches : W - floor.notchWidthInches;
  const iz = front ? D - floor.notchDepthInches : floor.notchDepthInches;
  const pts = (ps: { x: number; z: number }[]) => ps.map((q) => `${q.x},${q.z}`).join(' ');
  const drag = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.buttons !== 1 && e.type !== 'pointerdown') return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * (W + 48) - 24;
    const z = ((e.clientY - r.top) / r.height) * (D + 48) - 24;
    const snap = (v: number) => Math.min(360, Math.max(0, Math.round(v / 3) * 3));
    onPatch({
      notchWidthInches: snap(left ? x : W - x),
      notchDepthInches: snap(front ? D - z : z),
    });
  };
  return (
    <div className="col-span-2">
      <span className={lbl}>Top view · drag ● to size the cut · dashed = slab edge</span>
      <svg viewBox={`-24 -24 ${W + 48} ${D + 48}`} className="w-full rounded-md border border-slate-200 bg-white touch-none cursor-crosshair"
        role="img" aria-label="Footprint top view, drag corner to resize cut"
        onPointerDown={drag} onPointerMove={drag}>
        <rect x={0} y={0} width={W} height={D} fill="#FEF2F2" stroke="#FCA5A5" strokeDasharray="6 4" strokeWidth={2} />
        <polygon points={pts(poly)} fill="#E7DFCE" stroke="#334155" strokeWidth={3} />
        <polygon points={pts(slab)} fill="none" stroke="#1D4ED8" strokeWidth={2.5} strokeDasharray="8 5" />
        <circle cx={ix} cy={iz} r={13} fill="#1D4ED8" stroke="#fff" strokeWidth={4} />
        <text x={W / 2} y={-6} textAnchor="middle" fontSize={17} fill="#64748B">REAR</text>
        <text x={W / 2} y={D + 20} textAnchor="middle" fontSize={17} fontWeight={700} fill="#334155">FRONT</text>
        <text x={left ? floor.notchWidthInches / 2 : W - floor.notchWidthInches / 2}
          y={front ? D - floor.notchDepthInches / 2 : floor.notchDepthInches / 2}
          textAnchor="middle" fontSize={16} fontWeight={700} fill="#B91C1C">OPEN</text>
      </svg>
    </div>
  );
}

export function BuildingGeometryPanel({
  frontWidthFeet = 33,
  depthFeet = 30,
  upperFloors,
  onUpperFloorsChange,
  geometry,
  onChange,
}: Props) {
  const setFloor = (idx: number, patch: Record<string, unknown>) =>
    onChange({
      ...geometry,
      floorOverrides: {
        ...geometry.floorOverrides,
        [idx]: { ...(geometry.floorOverrides[idx] ?? {}), ...patch },
      },
    });
  const floorName = (i: number) =>
    i === 0 ? 'Ground Floor' : `${['', 'First', 'Second', 'Third', 'Fourth', 'Fifth'][i]} Floor`;
  return (
    <div className="mt-4 pt-3.5 border-t border-slate-100 space-y-3">
      <p className="text-xs font-semibold text-slate-900">
        Building geometry (G+0 – G+5)
      </p>
      <div className="grid grid-cols-6 gap-1 p-1 rounded-md bg-slate-100" role="group" aria-label="Select G plus floors">
        {[0, 1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={upperFloors === n}
            onClick={() => onUpperFloorsChange(n)}
            className={`h-8 rounded font-mono text-xs font-medium ${upperFloors === n ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
          >
            G+{n}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {BUILDING_GEOMETRY_TEMPLATES.map((t) => (
          <button
            key={t.id}
            type="button"
            title={t.description}
            onClick={() =>
              onChange(
                applyBuildingGeometryTemplate(
                  t.id as BuildingGeometryTemplateId,
                  upperFloors
                )
              )
            }
            className="min-h-9 px-2 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 text-left"
          >
            {t.name}
          </button>
        ))}
      </div>
      <FeetInches
        label="Parapet height"
        value={geometry.parapetHeightInches}
        min={0}
        max={96}
        onChange={(v) => onChange({ ...geometry, parapetHeightInches: v })}
      />
      {Array.from({ length: upperFloors + 1 }, (_, i) => {
        const ov = geometry.floorOverrides[i] ?? {};
        return (
          <div key={i} className="rounded-md border border-slate-100 bg-slate-50/60 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800">{floorName(i)}</span>
              <select
                aria-label={`${floorName(i)} role`}
                className="h-8 px-1.5 rounded-md bg-white border border-slate-300 text-xs"
                value={ov.role ?? 'standard'}
                onChange={(e) => {
                  const role = e.target.value as FloorRole;
                  const sug = FLOOR_ROLES.find((r) => r.id === role)?.suggestedClearInches;
                  setFloor(i, { role, ...(sug ? { clearHeightInches: sug } : {}) });
                }}
              >
                {FLOOR_ROLES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <FeetInches label="Clear height" value={ov.clearHeightInches ?? 120} min={72} max={216} onChange={(v) => setFloor(i, { clearHeightInches: v })} />
              <FeetInches label={i === upperFloors ? "Penthouse slab thickness" : "Slab thickness"} value={ov.slabThicknessInches ?? 6} min={4} max={18} onChange={(v) => setFloor(i, { slabThicknessInches: v })} />
              <SignedInches label="Left edge" value={ov.leftSetbackInches ?? 0} min={-72} max={240} hint="+ set in · − wider than plot" onChange={(v) => setFloor(i, { leftSetbackInches: v })} />
              <SignedInches label="Right edge" value={ov.rightSetbackInches ?? 0} min={-72} max={240} hint="+ set in · − wider than plot" onChange={(v) => setFloor(i, { rightSetbackInches: v })} />
              <FeetInches label="Front setback" value={ov.frontSetbackInches ?? 0} min={0} max={120} onChange={(v) => setFloor(i, { frontSetbackInches: v })} />
              <FeetInches label="Slab front projection" value={ov.slabFrontProjectionInches ?? 3} min={0} max={72} onChange={(v) => setFloor(i, { slabFrontProjectionInches: v })} />
              <FeetInches label="Slab side overhang" value={ov.slabSideOverhangInches ?? 2} min={0} max={72} onChange={(v) => setFloor(i, { slabSideOverhangInches: v })} />
              <div className="col-span-2 pt-1 border-t border-slate-200/70">
                <span className={lbl}>Draw Plot · Footprint + Slab cut (top ribbon → Draw Plot to draw outline)</span>
                <select aria-label={`${floorName(i)} footprint shape`} className="w-full h-8 px-1.5 rounded-md bg-white border border-slate-300 text-xs"
                  value={ov.footprintShape ?? 'rectangle'} onChange={(e) => {
                    const shape = e.target.value as FootprintShape;
                    setFloor(i, { footprintShape: shape,
                      ...(shape !== 'rectangle' ? { notchWidthInches: ov.notchWidthInches ?? 120, notchDepthInches: ov.notchDepthInches ?? 96, slabFollowsFootprint: ov.slabFollowsFootprint ?? true } : {}) });
                  }}>
                  {FOOTPRINT_SHAPES.map((o) => (<option key={o.id} value={o.id}>{o.name}</option>))}
                </select>
              </div>
              {(ov.footprintShape === 'l-notch' || ov.footprintShape === 'slant-cut') && (
                <>
                  <FootprintMini geometry={geometry} upperFloors={upperFloors} floorIndex={i}
                    frontWidthFeet={frontWidthFeet} depthFeet={depthFeet}
                    onPatch={(patch) => setFloor(i, patch)} />
                  <div>
                    <span className={lbl}>Cut corner</span>
                    <select aria-label={`${floorName(i)} cut corner`} className="w-full h-8 px-1.5 rounded-md bg-white border border-slate-300 text-xs"
                      value={ov.notchCorner ?? 'front-left'} onChange={(e) => setFloor(i, { notchCorner: e.target.value as NotchCorner })}>
                      {NOTCH_CORNERS.map((o) => (<option key={o.id} value={o.id}>{o.name}</option>))}
                    </select>
                  </div>
                  <div>
                    <FeetInches label="Notch width" value={ov.notchWidthInches ?? 120} min={0} max={360} onChange={(v) => setFloor(i, { notchWidthInches: v, slantOffsetInches: v })} />
                    <input aria-label={`${floorName(i)} notch width slider`} type="range" min={0} max={360} step={3} className="w-full accent-[#1D4ED8]"
                      value={ov.notchWidthInches ?? 120} onChange={(e) => setFloor(i, { notchWidthInches: Number(e.target.value), slantOffsetInches: Number(e.target.value) })} />
                  </div>
                  <div>
                    <FeetInches label="Notch depth" value={ov.notchDepthInches ?? 96} min={0} max={360} onChange={(v) => setFloor(i, { notchDepthInches: v })} />
                    <input aria-label={`${floorName(i)} notch depth slider`} type="range" min={0} max={360} step={3} className="w-full accent-[#1D4ED8]"
                      value={ov.notchDepthInches ?? 96} onChange={(e) => setFloor(i, { notchDepthInches: Number(e.target.value) })} />
                  </div>
                  {ov.footprintShape === 'slant-cut' && (
                    <>
                      <div>
                        <span className={lbl}>Slant angle · {ov.slantAngleDeg ?? 18}°</span>
                        <input aria-label={`${floorName(i)} slant angle degrees`} type="number" className={inp} value={ov.slantAngleDeg ?? 18} min={0} max={80}
                          onChange={(e) => {
                            const deg = Math.min(80, Math.max(0, Math.round(Number(e.target.value) || 0)));
                            const nw = ov.notchWidthInches ?? 120;
                            setFloor(i, { slantAngleDeg: deg, notchDepthInches: Math.min(360, Math.round(nw * Math.tan((deg * Math.PI) / 180))) });
                          }} />
                        <input aria-label={`${floorName(i)} slant angle slider`} type="range" min={0} max={60} step={1} className="w-full accent-[#1D4ED8]"
                          value={ov.slantAngleDeg ?? 18} onChange={(e) => {
                            const deg = Number(e.target.value); const nw = ov.notchWidthInches ?? 120;
                            setFloor(i, { slantAngleDeg: deg, notchDepthInches: Math.min(360, Math.round(nw * Math.tan((deg * Math.PI) / 180))) });
                          }} />
                      </div>
                      <FeetInches label="Slant offset (front cut)" value={ov.slantOffsetInches ?? ov.notchWidthInches ?? 120} min={0} max={360}
                        onChange={(v) => setFloor(i, { slantOffsetInches: v, notchWidthInches: v })} />
                    </>
                  )}
                </>
              )}
              {((ov.footprintShape ?? 'rectangle') !== 'rectangle' ||
                (geometry.floorOverrides[i + 1]?.footprintShape ?? 'rectangle') !== 'rectangle') && (
                <div className="col-span-2 rounded-md border border-blue-100 bg-blue-50/60 p-2 space-y-2">
                  <label className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-700">
                    Slab follows footprint (no slab over the cut)
                    <input aria-label={`${floorName(i)} slab follows footprint`} type="checkbox" className="h-4 w-4 accent-[#1D4ED8]"
                      checked={ov.slabFollowsFootprint ?? true}
                      onChange={(e) => setFloor(i, { slabFollowsFootprint: e.target.checked })} />
                  </label>
                  <div>
                    <span className={lbl}>Slab cut inset · {ov.slabCutInsetInches ?? 0}" {(ov.slabCutInsetInches ?? 0) > 0 ? '(slab pulled back)' : (ov.slabCutInsetInches ?? 0) < 0 ? '(slab lip into cut)' : '(flush + overhang)'}</span>
                    <div className="flex items-center gap-2">
                      <input aria-label={`${floorName(i)} slab cut inset slider`} type="range" min={-24} max={36} step={1} className="flex-1 accent-[#1D4ED8]"
                        value={ov.slabCutInsetInches ?? 0} onChange={(e) => setFloor(i, { slabCutInsetInches: Number(e.target.value) })} />
                      <input aria-label={`${floorName(i)} slab cut inset inches`} type="number" className={`${inp} w-16`} min={-72} max={72}
                        value={ov.slabCutInsetInches ?? 0} onChange={(e) => setFloor(i, { slabCutInsetInches: Math.min(72, Math.max(-72, Math.round(Number(e.target.value) || 0))) })} />
                    </div>
                  </div>
                  <label className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-700">
                    Show cut label in 2D
                    <input aria-label={`${floorName(i)} show cut label`} type="checkbox" className="h-4 w-4 accent-[#1D4ED8]"
                      checked={ov.showCutLabel ?? true}
                      onChange={(e) => setFloor(i, { showCutLabel: e.target.checked })} />
                  </label>
                </div>
              )}
              <div>
                <span className={lbl}>Slab soffit{i === upperFloors ? ' (penthouse slab)' : ''}</span>
                <select aria-label={`${floorName(i)} slab soffit`} className="w-full h-8 px-1.5 rounded-md bg-white border border-slate-300 text-xs"
                  value={ov.slabSoffit ?? 'flat'} onChange={(e) => setFloor(i, { slabSoffit: e.target.value as SlabSoffitStyle })}>
                  {SLAB_SOFFITS.map((o) => (<option key={o.id} value={o.id}>{o.name}</option>))}
                </select>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
