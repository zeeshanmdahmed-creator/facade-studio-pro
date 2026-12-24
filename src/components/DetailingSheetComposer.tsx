import { useEffect, useMemo, useRef, useState } from 'react';
import type { ParapetColors } from '../lib/parapetDesigns';
import { ArrowLeft, Printer } from 'lucide-react';
import { ElevationCanvas } from './ElevationCanvas';
import { ThreeDPreview } from './ThreeDPreview';
import { ZeeshanWordmark } from './ZeeshanWordmark';
import {
  DatumSettings,
  ElevationModel,
  PARAPET_STYLES,
  ParapetStyle,
  WALL_FINISHES,
  WallFinish,
  computeElevationModel,
  formatDatumLevel,
  formatFeetToFeetInches,
  formatInches,
} from '../lib/elevation';
import {
  ELEMENT_CATEGORY_BY_KIND,
  FacadeElement,
  getElementDefinition,
} from '../lib/elements';
import { ProjectInfo, formatProjectDate } from '../lib/projectInfo';
import type { CustomCallout } from '../lib/storage';
import {
  FloorMaterialAssignment,
  getLibraryMaterial,
} from '../lib/materialLibrary';

/**
 * Detailing Sheet Composer — a HASEN-style presentation detailing sheet
 * built from the live design: dimensioned front elevation, live 3D corner
 * view, auto-generated detail callout cards for element types actually
 * placed, materials palette and a Zeeshan Ahmed title block.
 * Print / Save PDF uses A3 landscape print CSS (body.print-detailing).
 */

interface DetailingSheetComposerProps {
  model: ElevationModel;
  elements: FacadeElement[];
  floorColors: Record<number, string>;
  floorFinishes: Record<number, WallFinish>;
  floorMaterials?: Record<number, FloorMaterialAssignment>;
  parapetStyle: ParapetStyle;
  parapetColors?: ParapetColors;
  datumSettings: DatumSettings;
  projectInfo: ProjectInfo;
  activeSide?: 'front' | 'left' | 'right' | 'rear';
  cornerSide?: 'left' | 'right';
  sideWidthsFeet?: Record<'front' | 'left' | 'right' | 'rear', number>;
  customCallouts?: CustomCallout[];
  gridLinesInches?: Partial<Record<'front' | 'left' | 'right' | 'rear', number[]>>;
  onClose: () => void;
}

type DetailKind =
  | 'parapet'
  | 'jaali'
  | 'cladding'
  | 'balcony'
  | 'gate'
  | 'window'
  | 'door'
  | 'lighting'
  | 'planter'
  | 'roof'
  | 'standard';

interface DetailCard {
  id: string;
  kind: DetailKind;
  title: string;
  note: string;
  meta: string;
  standard?: boolean;
}

const noop = () => {};

function typicalSize(els: FacadeElement[]): string {
  if (els.length === 0) return '';
  const counts = new Map<string, number>();
  for (const el of els) {
    const key = `${formatInches(el.widthInches)} × ${formatInches(el.heightInches)}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return best ? `Typ. ${best[0]}` : '';
}

function namesOf(els: FacadeElement[]): string {
  const names = [...new Set(els.map((el) => getElementDefinition(el.kind).name))];
  return names.slice(0, 3).join(' · ') + (names.length > 3 ? ` +${names.length - 3}` : '');
}

function buildDetailCards(
  elements: FacadeElement[],
  parapetStyle: ParapetStyle,
  model: ElevationModel,
  datumSettings: DatumSettings
): DetailCard[] {
  const parapetHLabel = formatInches(model.parapetHeightInches);
  const sillLabel = formatInches(datumSettings.sillHeightInches);
  const lintelLabel = formatInches(datumSettings.lintelHeightInches);
  const slabThicknesses = [...new Set(model.floors.map((f) => f.slabThicknessInches))];
  const slabLabel = slabThicknesses.length === 1 ? formatInches(slabThicknesses[0]) : `${formatInches(Math.min(...slabThicknesses))}–${formatInches(Math.max(...slabThicknesses))}`;
  const ftfVals = [...new Set(model.floors.map((f) => f.floorToFloorInches))];
  const ftfLabel = ftfVals.length === 1 ? formatInches(ftfVals[0]) : `${formatInches(Math.min(...ftfVals))}–${formatInches(Math.max(...ftfVals))}`;
  const byCat = (cat: string) =>
    elements.filter((el) => ELEMENT_CATEGORY_BY_KIND[el.kind] === cat);
  const byKindText = (re: RegExp) =>
    elements.filter((el) => re.test(el.kind) || re.test(getElementDefinition(el.kind).name));

  const cards: DetailCard[] = [];
  const parapetName =
    PARAPET_STYLES.find((s) => s.id === parapetStyle)?.name ?? 'Parapet';
  if (model.parapetHeightInches > 0) cards.push({
    id: 'parapet',
    kind: 'parapet',
    title: `Parapet — ${parapetName}`,
    note: `${parapetHLabel} parapet above terrace slab with coping; finish to match top-floor wall.`,
    meta: `Top level ${formatDatumLevel(model.parapetTopInches)}`,
  });

  const jaali = byKindText(/jaali|lattice|perforated|ventilator-block/i);
  if (jaali.length > 0) {
    cards.push({
      id: 'jaali',
      kind: 'jaali',
      title: 'Lattice / Jaali Screen',
      note: 'Perforated screen panel with framed edges; keep joints aligned to grid.',
      meta: `${jaali.length} placed · ${typicalSize(jaali)} · ${namesOf(jaali)}`,
    });
  }

  const cladding = byCat('cladding-panels').filter((el) => !jaali.includes(el));
  if (cladding.length > 0) {
    cards.push({
      id: 'cladding',
      kind: 'cladding',
      title: 'Cladding / Panel Finish',
      note: 'Panel joints to align with openings; sealant joints at panel breaks.',
      meta: `${cladding.length} placed · ${typicalSize(cladding)} · ${namesOf(cladding)}`,
    });
  }

  const balcony = [...byCat('balconies'), ...byCat('railings-parapet')];
  if (balcony.length > 0) {
    cards.push({
      id: 'balcony',
      kind: 'balcony',
      title: 'Balcony & Railing',
      note: '1\'-0" solid front wall with clear glass railing above; plain flat glass.',
      meta: `${balcony.length} placed · ${typicalSize(balcony)} · ${namesOf(balcony)}`,
    });
  }

  const gate = byCat('gates-compound');
  if (gate.length > 0) {
    cards.push({
      id: 'gate',
      kind: 'gate',
      title: 'Gate & Compound',
      note: 'Gate frame and compound wall to align with plinth and entrance steps.',
      meta: `${gate.length} placed · ${typicalSize(gate)} · ${namesOf(gate)}`,
    });
  }

  const windows = byCat('windows').filter((el) => !jaali.includes(el));
  if (windows.length > 0) {
    cards.push({
      id: 'window',
      kind: 'window',
      title: 'Windows & Ventilators',
      note: `Sill ${sillLabel}, lintel ${lintelLabel} above FFL unless noted; plain flat glass.`,
      meta: `${windows.length} placed · ${typicalSize(windows)} · ${namesOf(windows)}`,
    });
  }

  const doors = byCat('doors');
  if (doors.length > 0 && cards.length < 6) {
    cards.push({
      id: 'door',
      kind: 'door',
      title: 'Doors',
      note: 'Door frames flush with wall finish; threshold at plinth level.',
      meta: `${doors.length} placed · ${typicalSize(doors)} · ${namesOf(doors)}`,
    });
  }

  const lighting = byKindText(/light/i);
  if (lighting.length > 0 && cards.length < 6) {
    cards.push({
      id: 'lighting',
      kind: 'lighting',
      title: 'Facade Lighting',
      note: 'Wall-washer / cove points as placed; wiring concealed in wall chase.',
      meta: `${lighting.length} placed · ${namesOf(lighting)}`,
    });
  }

  const planter = byKindText(/planter|garden/i);
  if (planter.length > 0 && cards.length < 6) {
    cards.push({
      id: 'planter',
      kind: 'planter',
      title: 'Planter Detail',
      note: 'Planter box with drainage outlet; waterproof inner faces.',
      meta: `${planter.length} placed · ${typicalSize(planter)} · ${namesOf(planter)}`,
    });
  }

  const roof = byCat('roof-terrace');
  if (roof.length > 0 && cards.length < 6) {
    cards.push({
      id: 'roof',
      kind: 'roof',
      title: 'Roof & Terrace',
      note: 'Terrace elements set back from parapet line; falls to rainwater outlet.',
      meta: `${roof.length} placed · ${namesOf(roof)}`,
    });
  }

  const standards: DetailCard[] = [
    {
      id: 'std-plinth',
      kind: 'standard',
      title: 'Plinth & Steps',
      note: 'Plinth band with steps to entrance; damp-proof course at plinth top.',
      meta: `Plinth ${formatInches(model.plinthTopInches)} above GL`,
      standard: true,
    },
    {
      id: 'std-slab',
      kind: 'standard',
      title: 'Slab Band',
      note: `${slabLabel} slab band expressed on facade at every floor level.`,
      meta: `Floor-to-floor ${ftfLabel}`,
      standard: true,
    },
    {
      id: 'std-sill',
      kind: 'standard',
      title: 'Sill & Lintel',
      note: `Standard sill ${sillLabel} and lintel ${lintelLabel} above finished floor level.`,
      meta: 'Unless noted on elevation',
      standard: true,
    },
  ];
  for (const s of standards) {
    if (cards.length >= 6) break;
    cards.push(s);
  }
  return cards.slice(0, 6);
}

function DetailDiagram({ kind, parapetHeightLabel = "3'-3\"" }: { kind: DetailKind; parapetHeightLabel?: string }) {
  const stroke = '#334155';
  const accent = '#6E1E28';
  const gold = '#B8912F';
  const common = {
    width: 92,
    height: 74,
    viewBox: '0 0 92 74',
    fill: 'none',
    'aria-hidden': true,
  } as const;
  switch (kind) {
    case 'jaali':
      return (
        <svg {...common}>
          <rect x="10" y="6" width="72" height="62" stroke={stroke} strokeWidth="2" />
          {[24, 38, 52, 66].map((x) =>
            [18, 32, 46, 60].map((y) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="4.5" stroke={accent} strokeWidth="1.6" />
            ))
          )}
        </svg>
      );
    case 'cladding':
      return (
        <svg {...common}>
          <rect x="10" y="6" width="72" height="62" stroke={stroke} strokeWidth="2" />
          {[22, 34, 46, 58].map((y) => (
            <line key={y} x1="10" y1={y} x2="82" y2={y} stroke={gold} strokeWidth="2" />
          ))}
          <line x1="46" y1="6" x2="46" y2="68" stroke={stroke} strokeWidth="1.2" strokeDasharray="4 3" />
        </svg>
      );
    case 'balcony':
      return (
        <svg {...common}>
          <line x1="14" y1="66" x2="82" y2="66" stroke={stroke} strokeWidth="2.5" />
          <rect x="58" y="44" width="10" height="22" fill="#E7DFD3" stroke={stroke} strokeWidth="1.6" />
          <rect x="58" y="14" width="10" height="30" fill="#C9DEEE" fillOpacity="0.55" stroke={stroke} strokeWidth="1.6" />
          <line x1="14" y1="66" x2="14" y2="14" stroke={stroke} strokeWidth="2" />
          <line x1="14" y1="44" x2="58" y2="44" stroke={gold} strokeWidth="1.4" strokeDasharray="4 3" />
          <text x="30" y="40" fontSize="8" fill={stroke}>glass</text>
          <text x="24" y="60" fontSize="8" fill={stroke}>1&apos;-0&quot; wall</text>
        </svg>
      );
    case 'gate':
      return (
        <svg {...common}>
          <rect x="8" y="10" width="10" height="58" fill="#E7DFD3" stroke={stroke} strokeWidth="1.6" />
          <rect x="74" y="10" width="10" height="58" fill="#E7DFD3" stroke={stroke} strokeWidth="1.6" />
          {[28, 38, 48, 58].map((x) => (
            <line key={x} x1={x} y1="16" x2={x} y2="68" stroke={accent} strokeWidth="2.4" />
          ))}
          <line x1="18" y1="24" x2="74" y2="24" stroke={stroke} strokeWidth="2" />
          <line x1="18" y1="58" x2="74" y2="58" stroke={stroke} strokeWidth="2" />
        </svg>
      );
    case 'window':
      return (
        <svg {...common}>
          <rect x="18" y="8" width="56" height="58" fill="#C9DEEE" fillOpacity="0.5" stroke={stroke} strokeWidth="2.4" />
          <line x1="46" y1="8" x2="46" y2="66" stroke={stroke} strokeWidth="1.8" />
          <line x1="18" y1="30" x2="74" y2="30" stroke={stroke} strokeWidth="1.4" />
          <line x1="12" y1="70" x2="80" y2="70" stroke={gold} strokeWidth="2.4" />
        </svg>
      );
    case 'door':
      return (
        <svg {...common}>
          <rect x="30" y="6" width="34" height="62" fill="#E7DFD3" stroke={stroke} strokeWidth="2.2" />
          <line x1="47" y1="6" x2="47" y2="68" stroke={stroke} strokeWidth="1.4" />
          <circle cx="43" cy="38" r="2.2" fill={accent} />
          <circle cx="51" cy="38" r="2.2" fill={accent} />
        </svg>
      );
    case 'lighting':
      return (
        <svg {...common}>
          <line x1="20" y1="6" x2="20" y2="68" stroke={stroke} strokeWidth="2.4" />
          <rect x="20" y="30" width="10" height="14" fill={gold} stroke={stroke} strokeWidth="1.4" />
          {[18, 30, 42, 54].map((y) => (
            <line key={y} x1="34" y1="37" x2="78" y2={y} stroke={gold} strokeWidth="1.6" strokeDasharray="5 3" />
          ))}
        </svg>
      );
    case 'planter':
      return (
        <svg {...common}>
          <path d="M18 40 L74 40 L68 66 L24 66 Z" fill="#E7DFD3" stroke={stroke} strokeWidth="1.8" />
          <path d="M46 40 C40 26 30 24 24 14 M46 40 C46 24 52 18 60 10 M46 40 C42 28 44 18 46 8" stroke="#4D7C0F" strokeWidth="2.2" fill="none" />
          <circle cx="46" cy="58" r="2.4" fill={accent} />
        </svg>
      );
    case 'roof':
      return (
        <svg {...common}>
          <path d="M12 34 L46 12 L80 34" stroke={accent} strokeWidth="3" fill="none" />
          <line x1="20" y1="44" x2="72" y2="44" stroke={stroke} strokeWidth="2" />
          <rect x="26" y="44" width="40" height="24" fill="#F1F5F9" stroke={stroke} strokeWidth="1.6" />
        </svg>
      );
    case 'parapet':
      return (
        <svg {...common}>
          <rect x="34" y="18" width="24" height="44" fill="#F1F5F9" stroke={stroke} strokeWidth="1.8" />
          <rect x="28" y="10" width="36" height="8" fill="#E7DFD3" stroke={stroke} strokeWidth="1.8" />
          <line x1="10" y1="62" x2="82" y2="62" stroke={stroke} strokeWidth="2.4" />
          <line x1="70" y1="14" x2="70" y2="62" stroke={gold} strokeWidth="1.4" strokeDasharray="4 3" />
          <text x="72" y="42" fontSize="8" fill={stroke}>{parapetHeightLabel}</text>
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <rect x="16" y="14" width="60" height="12" fill="#E7DFD3" stroke={stroke} strokeWidth="1.6" />
          <rect x="16" y="28" width="60" height="12" fill="#F1F5F9" stroke={stroke} strokeWidth="1.6" />
          <rect x="16" y="42" width="60" height="12" fill="#C9DEEE" fillOpacity="0.5" stroke={stroke} strokeWidth="1.6" />
          <line x1="10" y1="62" x2="82" y2="62" stroke={stroke} strokeWidth="2.4" />
        </svg>
      );
  }
}

function NorthArrow() {
  return (
    <svg width="46" height="46" viewBox="0 0 54 54" aria-label="North arrow" role="img">
      <circle cx="27" cy="27" r="25" fill="none" stroke="#0F172A" strokeWidth="1.5" />
      <path d="M27 10 L33 32 L27 28 L21 32 Z" fill="#0F172A" />
      <text x="27" y="46" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F172A">
        N
      </text>
    </svg>
  );
}

export function DetailingSheetComposer({
  model,
  elements,
  floorColors,
  floorFinishes,
  floorMaterials,
  parapetStyle,
  parapetColors,
  datumSettings,
  projectInfo,
  activeSide,
  cornerSide,
  sideWidthsFeet,
  customCallouts,
  gridLinesInches,
  onClose,
}: DetailingSheetComposerProps) {
  const [title, setTitle] = useState('FACADE DETAILING SHEET');
  const [layout, setLayout] = useState<'elevation-3d' | 'elevation'>('elevation-3d');
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [sheetSide, setSheetSide] = useState<'front' | 'left' | 'right' | 'rear'>(activeSide ?? 'front');
  const printCleanupRef = useRef<(() => void) | null>(null);
  const sideModel = useMemo(() => {
    const sideW = sideWidthsFeet?.[sheetSide] ?? model.plotWidthFeet;
    if (sheetSide === 'front' || Math.abs(sideW - model.plotWidthFeet) < 0.01) return model;
    return computeElevationModel(sideW, model.upperFloors, model.plinthTopInches, model.buildingGeometry);
  }, [sheetSide, sideWidthsFeet, model]);
  const sideElements = useMemo(() => elements.filter((el) => (el.side ?? 'front') === sheetSide), [elements, sheetSide]);
  const sideTitleLabel = sheetSide === 'left' ? 'LEFT SIDE ELEVATION' : sheetSide === 'right' ? 'RIGHT SIDE ELEVATION' : sheetSide === 'rear' ? 'REAR ELEVATION' : 'FRONT ELEVATION';
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); printCleanupRef.current?.(); document.body.classList.remove('print-detailing'); };
  }, [onClose]);
  const cards = useMemo(
    () => buildDetailCards(sideElements, parapetStyle, sideModel, datumSettings),
    [sideElements, parapetStyle, sideModel, datumSettings]
  );
  const visibleCards = cards.filter((c) => !hidden.has(c.id));

  const palette = useMemo(() => {
    const items: { label: string; hex: string }[] = [];
    for (const floor of model.floors) {
      const hex = floorColors[floor.index] ?? '#FFFFFF';
      const finishId = floorFinishes[floor.index] ?? 'smooth';
      const finish = WALL_FINISHES.find((f) => f.id === finishId)?.name ?? finishId;
      const libName = getLibraryMaterial(
        floorMaterials?.[floor.index]?.materialId
      )?.name;
      items.push({ label: `${floor.code} · ${libName ?? finish}`, hex });
    }
    const seen = new Set(items.map((i) => i.hex.toUpperCase()));
    for (const el of elements) {
      const hex = el.color?.toUpperCase();
      if (hex && !seen.has(hex) && items.length < 10) {
        seen.add(hex);
        items.push({ label: getElementDefinition(el.kind).name, hex: el.color });
      }
    }
    return items;
  }, [model, floorColors, floorFinishes, floorMaterials, elements]);

  const toggleCard = (id: string) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const handlePrint = () => {
    printCleanupRef.current?.();
    document.body.classList.add('print-detailing');
    const cleanup = () => {
      document.body.classList.remove('print-detailing');
      window.removeEventListener('afterprint', cleanup);
      printCleanupRef.current = null;
    };
    printCleanupRef.current = cleanup;
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => window.print(), 150);
  };

  const revision = projectInfo.revisions[projectInfo.revisions.length - 1]?.rev ?? '0';

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-800 flex flex-col"
      role="dialog"
      aria-label="Detailing Sheet Composer"
      data-testid="detailing-sheet-composer"
    >
      <style>{`@page { size: A3 landscape; margin: 0; }`}</style>

      {/* Composer controls (screen only) */}
      <div className="no-print shrink-0 bg-white border-b border-slate-200 px-3 py-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onClose}
          className="h-8 px-3 rounded-md bg-[#1D4ED8] text-white text-[11px] font-medium inline-flex items-center gap-1.5 hover:bg-[#1E40AF]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to editor
        </button>
        <span className="text-sm font-semibold text-slate-900">Detailing Sheet</span>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Sheet title"
          className="h-8 px-2 rounded-md border border-slate-300 text-xs w-56"
        />
        <label className="text-[11px] text-slate-600 inline-flex items-center gap-1.5">
          Layout
          <select
            value={layout}
            onChange={(e) => setLayout(e.target.value as 'elevation-3d' | 'elevation')}
            aria-label="Sheet layout"
            className="h-8 rounded-md border border-slate-300 text-xs px-1.5"
          >
            <option value="elevation-3d">Elevation + 3D</option>
            <option value="elevation">Elevation only</option>
          </select>
        </label>
        <label className="text-[11px] text-slate-600 inline-flex items-center gap-1.5">
          Side
          <select value={sheetSide} onChange={(e) => setSheetSide(e.target.value as 'front' | 'left' | 'right' | 'rear')} aria-label="Sheet elevation side" className="h-8 rounded-md border border-slate-300 text-xs px-1.5">
            <option value="front">Front</option><option value="left">Left Side</option><option value="right">Right Side</option><option value="rear">Rear</option>
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {cards.map((card, i) => (
            <label key={card.id} className="text-[11px] text-slate-600 inline-flex items-center gap-1">
              <input
                type="checkbox"
                checked={!hidden.has(card.id)}
                onChange={() => toggleCard(card.id)}
                aria-label={`Show detail D-${String(i + 1).padStart(2, '0')} ${card.title}`}
              />
              D-{String(i + 1).padStart(2, '0')}
            </label>
          ))}
        </div>
        <button
          type="button"
          onClick={handlePrint}
          className="h-8 px-3 rounded-md bg-[#6E1E28] text-white text-[11px] font-medium inline-flex items-center gap-1.5 hover:bg-[#581722] ml-auto"
        >
          <Printer className="w-3.5 h-3.5" aria-hidden="true" />
          Print / Save PDF (A3)
        </button>
      </div>

      <div className="flex-1 overflow-auto p-4 flex justify-center items-start">
        {/* A3 landscape sheet: 1600 × 1131 px on screen ≈ 420 × 297 mm in print */}
        <div
          id="detailing-sheet"
          style={{
            width: 1587,
            height: 1122,
            flexShrink: 0,
            background: '#FFFFFF',
            color: '#0F172A',
            fontFamily: "'Plus Jakarta Sans', sans-serif",
            position: 'relative',
            overflow: 'hidden',
            boxShadow: '0 10px 40px rgba(0,0,0,0.45)',
          }}
        >
          <div style={{ position: 'absolute', inset: 18, border: '2px solid #0F172A', pointerEvents: 'none' }} />
          <div style={{ position: 'absolute', inset: 26, border: '1px solid #94A3B8', pointerEvents: 'none' }} />

          <div style={{ position: 'absolute', left: 44, right: 44, top: 38, bottom: 38, display: 'flex', flexDirection: 'column' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #6E1E28', paddingBottom: 10 }}>
              <div>
                <ZeeshanWordmark size="lg" />
                <div style={{ fontSize: 12, color: '#64748B', marginTop: 6 }}>
                  {projectInfo.projectName || 'Facade design'}
                  {projectInfo.clientName ? ` · Client: ${projectInfo.clientName}` : ''}
                  {' · '}{formatProjectDate(projectInfo.date)}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: '0.04em' }}>
                  {title.trim() || 'FACADE DETAILING SHEET'}
                </div>
                <div style={{ fontSize: 12, color: '#64748B', marginTop: 4 }}>
                  Sheet FS-01 · {model.buildingCode} · Plot {formatFeetToFeetInches(model.plotWidthFeet)} wide ·
                  Height {formatInches(model.totalHeightInches)}
                </div>
                <div style={{ display: 'flex', gap: 14, alignItems: 'center', justifyContent: 'flex-end', marginTop: 6 }}>
                  <NorthArrow />
                </div>
              </div>
            </div>

            {/* Main panels */}
            <div style={{ display: 'flex', gap: 16, marginTop: 14 }}>
              <div style={{ flex: layout === 'elevation-3d' ? '0 0 1000px' : '1 1 auto' }}>
                <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.14em', color: '#6E1E28' }}>
                  {sideTitleLabel} · WIDTH {formatFeetToFeetInches(sideModel.plotWidthFeet)} · PARAPET TOP {formatDatumLevel(sideModel.parapetTopInches)}
                </div>
                <div style={{ border: '1px solid #CBD5E1', marginTop: 6, background: '#FFFFFF', height: 535, position: 'relative', overflow: 'hidden' }}>
                  <ElevationCanvas
                    side={sheetSide}
                    model={sideModel}
                    parapetStyle={parapetStyle}
                        parapetColors={parapetColors}
                    elements={sideElements}
                    floorColors={floorColors}
                    floorFinishes={floorFinishes}
                    floorMaterials={floorMaterials}
                    selectedId={null}
                    snapEnabled={false}
                    datumSettings={datumSettings}
                    compoundZoneEnabled={false}
                    dropPreview={null}
                    fixedSize={{ width: layout === 'elevation-3d' ? 998 : 1495, height: 535 }}
                    customCallouts={(customCallouts ?? []).filter((c) => c.side === sheetSide)}
                    gridLinesInches={gridLinesInches?.[sheetSide]}
                    onSelectElement={noop}
                    onSelectFloor={noop}
                    onUpdateElement={noop}
                  />
                </div>
                <div style={{ fontSize: 11, color: '#475569', marginTop: 6 }}>
                  Levels: {sideModel.floors.map((f) => `${f.code} FFL ${formatDatumLevel(f.floorLevelInches)}`).join(' · ')}
                  {' · '}Terrace {formatDatumLevel(sideModel.terraceLevelInches)}
                </div>
              </div>

              {layout === 'elevation-3d' && (
                <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.14em', color: '#6E1E28' }}>
                    3D CORNER VIEW
                  </div>
                  <div style={{ border: '1px solid #CBD5E1', marginTop: 6, height: 535, position: 'relative', overflow: 'hidden' }}>
                    <ThreeDPreview
                      model={model}
                      elements={elements}
                      activeSide={activeSide}
                      cornerSide={cornerSide}
                      sideWidthsFeet={sideWidthsFeet}
                      floorColors={floorColors}
                      floorFinishes={floorFinishes}
                      floorMaterials={floorMaterials}
                      parapetStyle={parapetStyle}
                        parapetColors={parapetColors}
                      onClose={noop}
                      embedded
                    />
                  </div>
                  <div style={{ fontSize: 11, color: '#475569', marginTop: 6 }}>
                    Live 3D of the current design · drag inside the panel to orbit before printing
                  </div>
                </div>
              )}
            </div>

            {/* Detail callout strip */}
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.14em', color: '#6E1E28' }}>
                DETAIL CALLOUTS
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(${Math.max(1, visibleCards.length)}, 1fr)`,
                  gap: 12,
                  marginTop: 6,
                }}
              >
                {visibleCards.map((card) => {
                  const idx = cards.indexOf(card);
                  return (
                    <div key={card.id} style={{ border: '1px solid #CBD5E1', padding: '10px 12px', minHeight: 148 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                        <span style={{ fontWeight: 800, color: '#6E1E28', fontSize: 13 }}>
                          D-{String(idx + 1).padStart(2, '0')}
                        </span>
                        {card.standard && (
                          <span style={{ fontSize: 9, letterSpacing: '0.1em', color: '#64748B' }}>STANDARD DETAIL</span>
                        )}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'center', margin: '4px 0' }}>
                        <DetailDiagram kind={card.kind} parapetHeightLabel={formatInches(sideModel.parapetHeightInches)} />
                      </div>
                      <div style={{ fontWeight: 700, fontSize: 13, lineHeight: 1.25 }}>{card.title}</div>
                      <div style={{ fontSize: 11, color: '#334155', marginTop: 3, lineHeight: 1.35 }}>{card.note}</div>
                      <div style={{ fontSize: 10.5, color: '#64748B', marginTop: 4, lineHeight: 1.35 }}>{card.meta}</div>
                    </div>
                  );
                })}
                {visibleCards.length === 0 && (
                  <div style={{ fontSize: 12, color: '#64748B', padding: 12 }}>
                    All detail cards are switched off — tick a D-number above to show one.
                  </div>
                )}
              </div>
            </div>

            {/* Palette + title block footer */}
            <div style={{ marginTop: 'auto', display: 'flex', gap: 16, alignItems: 'stretch', borderTop: '2px solid #0F172A', paddingTop: 10 }}>
              <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.14em', color: '#64748B' }}>
                  MATERIALS / PALETTE
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 6 }}>
                  {palette.map((item, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span
                        style={{
                          width: 22,
                          height: 22,
                          background: item.hex,
                          border: '1px solid #94A3B8',
                          display: 'inline-block',
                        }}
                      />
                      <span style={{ fontSize: 11, color: '#334155' }}>
                        {item.label} <span style={{ fontFamily: 'monospace', color: '#64748B' }}>{item.hex.toUpperCase()}</span>
                      </span>
                    </div>
                  ))}
                </div>
                <div style={{ fontSize: 10.5, color: '#64748B', marginTop: 8 }}>
                  Presentation detailing — verify site measurements before fabrication.
                </div>
              </div>
              <table style={{ borderCollapse: 'collapse', fontSize: 11.5, border: '1.5px solid #0F172A', width: 620 }}>
                <tbody>
                  <tr>
                    <td style={{ padding: '5px 10px', borderRight: '1px solid #CBD5E1', width: '34%' }}>
                      <div style={{ fontSize: 9, letterSpacing: '0.12em', color: '#64748B' }}>PROJECT</div>
                      <div style={{ fontWeight: 700 }}>{projectInfo.projectName || '—'}</div>
                    </td>
                    <td style={{ padding: '5px 10px', borderRight: '1px solid #CBD5E1' }}>
                      <div style={{ fontSize: 9, letterSpacing: '0.12em', color: '#64748B' }}>CLIENT</div>
                      <div>{projectInfo.clientName || '—'}</div>
                    </td>
                    <td style={{ padding: '5px 10px' }}>
                      <div style={{ fontSize: 9, letterSpacing: '0.12em', color: '#64748B' }}>SHEET / REV</div>
                      <div style={{ fontFamily: 'monospace' }}>FS-01 / {revision}</div>
                    </td>
                  </tr>
                  <tr style={{ borderTop: '1px solid #CBD5E1' }}>
                    <td style={{ padding: '5px 10px', borderRight: '1px solid #CBD5E1' }}>
                      <div style={{ fontSize: 9, letterSpacing: '0.12em', color: '#64748B' }}>DRAWN BY</div>
                      <div style={{ fontWeight: 800, fontSize: 13 }}>{projectInfo.drawnBy || 'Zeeshan Ahmed'}</div>
                    </td>
                    <td style={{ padding: '5px 10px', borderRight: '1px solid #CBD5E1' }}>
                      <div style={{ fontSize: 9, letterSpacing: '0.12em', color: '#64748B' }}>CHECKED BY</div>
                      <div>{projectInfo.checkedBy || '—'}</div>
                    </td>
                    <td style={{ padding: '5px 10px' }}>
                      <div style={{ fontSize: 9, letterSpacing: '0.12em', color: '#64748B' }}>DATE / SCALE</div>
                      <div>{formatProjectDate(projectInfo.date)} · NTS</div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
