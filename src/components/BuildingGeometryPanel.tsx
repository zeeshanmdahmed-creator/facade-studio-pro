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
  formatInches,
} from '../lib/elevation';

interface Props {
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

export function BuildingGeometryPanel({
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
              <div>
                <span className={lbl}>Footprint shape (corner / slant plot)</span>
                <select aria-label={`${floorName(i)} footprint shape`} className="w-full h-8 px-1.5 rounded-md bg-white border border-slate-300 text-xs"
                  value={ov.footprintShape ?? 'rectangle'} onChange={(e) => setFloor(i, { footprintShape: e.target.value as FootprintShape })}>
                  {FOOTPRINT_SHAPES.map((o) => (<option key={o.id} value={o.id}>{o.name}</option>))}
                </select>
              </div>
              {(ov.footprintShape ?? 'rectangle') !== 'rectangle' && (
                <>
                  <div>
                    <span className={lbl}>Cut corner</span>
                    <select aria-label={`${floorName(i)} cut corner`} className="w-full h-8 px-1.5 rounded-md bg-white border border-slate-300 text-xs"
                      value={ov.notchCorner ?? 'front-left'} onChange={(e) => setFloor(i, { notchCorner: e.target.value as NotchCorner })}>
                      {NOTCH_CORNERS.map((o) => (<option key={o.id} value={o.id}>{o.name}</option>))}
                    </select>
                  </div>
                  <FeetInches label="Notch width" value={ov.notchWidthInches ?? 120} min={0} max={360} onChange={(v) => setFloor(i, { notchWidthInches: v })} />
                  <FeetInches label="Notch depth" value={ov.notchDepthInches ?? 96} min={0} max={360} onChange={(v) => setFloor(i, { notchDepthInches: v })} />
                  {ov.footprintShape === 'slant-cut' && (
                    <>
                      <div>
                        <span className={lbl}>Slant angle · {ov.slantAngleDeg ?? 18}°</span>
                        <input aria-label={`${floorName(i)} slant angle degrees`} type="number" className={inp} value={ov.slantAngleDeg ?? 18} min={0} max={80}
                          onChange={(e) => setFloor(i, { slantAngleDeg: Math.min(80, Math.max(0, Math.round(Number(e.target.value) || 0))) })} />
                      </div>
                      <FeetInches label="Slant offset" value={ov.slantOffsetInches ?? 60} min={0} max={360} onChange={(v) => setFloor(i, { slantOffsetInches: v })} />
                    </>
                  )}
                </>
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
