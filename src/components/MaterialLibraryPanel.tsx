import { Check, Heart, RotateCw, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  FloorMaterialAssignment,
  LIBRARY_MATERIALS,
  MATERIAL_CATEGORIES,
  MaterialCategory,
  effectiveTileFt,
  getLibraryMaterial,
  getMaterialDataUrl,
  loadMaterialFavourites,
  loadMaterialRecent,
  pushMaterialRecent,
  saveMaterialFavourites,
} from '../lib/materialLibrary';

/**
 * Stage 8 — Material Library picker (Twinmotion-like): category chips,
 * search, thumbnail grid, favourites + recent, tile-scale / rotate / tint
 * controls. Applies to the active floor's wall zone; the same texture
 * drives the 2D SVG pattern and the 3D PBR material at true scale.
 * Thumbnails are the actual shared texture (WebP data URL), baked lazily
 * only for materials on screen.
 */

const TINTS: readonly { name: string; hex: string | null }[] = [
  { name: 'No tint', hex: null },
  { name: 'Warm', hex: '#F2D8B8' },
  { name: 'Cool', hex: '#C9D6E4' },
  { name: 'Sage', hex: '#CBD8C2' },
  { name: 'Deep', hex: '#8E8E94' },
] as const;

type Filter = MaterialCategory | 'All' | 'Favourites' | 'Recent';

export function MaterialLibraryPanel({
  floorName,
  assignment,
  onApply,
}: {
  floorName: string;
  assignment: FloorMaterialAssignment | undefined;
  onApply: (next: FloorMaterialAssignment | null) => void;
}) {
  const [filter, setFilter] = useState<Filter>('All');
  const [query, setQuery] = useState('');
  const [favourites, setFavourites] = useState<string[]>(() =>
    loadMaterialFavourites()
  );
  const [recent, setRecent] = useState<string[]>(() => loadMaterialRecent());

  const active = getLibraryMaterial(assignment?.materialId);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return LIBRARY_MATERIALS.filter((m) => {
      if (filter === 'Favourites' && !favourites.includes(m.id)) return false;
      if (filter === 'Recent' && !recent.includes(m.id)) return false;
      if (
        filter !== 'All' &&
        filter !== 'Favourites' &&
        filter !== 'Recent' &&
        m.category !== filter
      )
        return false;
      if (q && !`${m.name} ${m.category}`.toLowerCase().includes(q))
        return false;
      return true;
    }).sort((a, b) =>
      filter === 'Recent'
        ? recent.indexOf(a.id) - recent.indexOf(b.id)
        : 0
    );
  }, [filter, query, favourites, recent]);

  const applyMaterial = (materialId: string) => {
    const mat = getLibraryMaterial(materialId);
    if (!mat) return;
    setRecent(pushMaterialRecent(materialId));
    onApply({
      materialId,
      scale: assignment?.materialId === materialId ? assignment.scale : 1,
      rotationDeg:
        assignment?.materialId === materialId ? assignment.rotationDeg : 0,
      ...(assignment?.materialId === materialId && assignment.tintHex
        ? { tintHex: assignment.tintHex }
        : {}),
    });
  };

  const toggleFavourite = (materialId: string) => {
    const next = favourites.includes(materialId)
      ? favourites.filter((id) => id !== materialId)
      : [materialId, ...favourites];
    setFavourites(next);
    saveMaterialFavourites(next);
  };

  const tile = active && assignment ? effectiveTileFt(active, assignment) : null;

  return (
    <div data-testid="material-library" className="mt-3.5 pt-3 border-t border-slate-100">
      <div className="flex items-baseline justify-between gap-2 mb-1">
        <h4 className="text-xs font-semibold text-slate-900">
          Material Library
        </h4>
        <span className="text-[11px] text-slate-500">{floorName} wall</span>
      </div>
      <p className="text-[11px] text-slate-500 mb-2.5">
        {active
          ? `${active.name} · tile ${tile?.widthFt.toFixed(1)} × ${tile?.heightFt.toFixed(1)} ft · same texture in 2D + 3D`
          : 'Pick a material — it applies to this floor in 2D and 3D at true scale.'}
      </p>

      {/* Search */}
      <div className="relative mb-2">
        <Search
          className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search stone, teak, brick…"
          aria-label="Search materials"
          className="w-full h-9 pl-8 pr-3 rounded-md bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
        />
      </div>

      {/* Category chips */}
      <div
        className="flex flex-wrap gap-1 mb-2.5"
        role="group"
        aria-label="Material categories"
      >
        {(['All', ...MATERIAL_CATEGORIES, 'Favourites', 'Recent'] as Filter[]).map(
          (cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              aria-pressed={filter === cat}
              className={`h-7 px-2 rounded-full border text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                filter === cat
                  ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          )
        )}
      </div>

      {/* Thumbnail grid — thumbnails ARE the shared 2D/3D texture */}
      {visible.length === 0 ? (
        <p className="text-xs text-slate-500 py-3 text-center">
          {filter === 'Favourites'
            ? 'No favourites yet — tap the heart on a material.'
            : filter === 'Recent'
              ? 'Nothing applied yet in this session history.'
              : 'No material matches that search.'}
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-1.5 max-h-72 overflow-y-auto pr-0.5">
          {visible.map((mat) => {
            const isActive = assignment?.materialId === mat.id;
            const isFav = favourites.includes(mat.id);
            return (
              <div key={mat.id} className="relative">
                <button
                  type="button"
                  onClick={() => applyMaterial(mat.id)}
                  aria-pressed={isActive}
                  aria-label={`Apply ${mat.name} to ${floorName} wall, tile ${mat.tileWidthFt} by ${mat.tileHeightFt} feet`}
                  data-material-id={mat.id}
                  className={`w-full rounded-md border overflow-hidden text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                    isActive
                      ? 'border-[#1D4ED8] ring-1 ring-[#1D4ED8]'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <img
                    src={getMaterialDataUrl(mat.id)}
                    alt=""
                    loading="lazy"
                    className="w-full h-14 object-cover block"
                    draggable={false}
                  />
                  <span className="block px-1.5 py-1 bg-white">
                    <span className="block text-[10px] font-medium text-slate-800 leading-tight truncate">
                      {mat.name}
                    </span>
                    <span className="block text-[9px] text-slate-400 font-mono tabular-nums">
                      {mat.tileWidthFt}×{mat.tileHeightFt} ft
                    </span>
                  </span>
                  {isActive && (
                    <span className="absolute top-1 left-1 h-4 w-4 rounded-full bg-[#1D4ED8] text-white inline-flex items-center justify-center">
                      <Check className="w-2.5 h-2.5" aria-hidden="true" />
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => toggleFavourite(mat.id)}
                  aria-pressed={isFav}
                  aria-label={`${isFav ? 'Remove' : 'Add'} ${mat.name} ${isFav ? 'from' : 'to'} favourites`}
                  className={`absolute top-1 right-1 h-5 w-5 rounded-full inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                    isFav
                      ? 'bg-white text-red-500'
                      : 'bg-white/85 text-slate-400 hover:text-red-400'
                  }`}
                >
                  <Heart
                    className="w-3 h-3"
                    fill={isFav ? 'currentColor' : 'none'}
                    aria-hidden="true"
                  />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Controls for the applied material */}
      {active && assignment && (
        <div className="mt-3 space-y-2.5">
          <div>
            <div className="flex items-baseline justify-between gap-2 mb-1">
              <label
                htmlFor="material-tile-scale"
                className="text-[11px] font-medium text-slate-700"
              >
                Tile size
              </label>
              <span className="font-mono tabular-nums text-[11px] text-slate-500">
                {tile?.widthFt.toFixed(1)} × {tile?.heightFt.toFixed(1)} ft
              </span>
            </div>
            <input
              id="material-tile-scale"
              type="range"
              min={0.5}
              max={2}
              step={0.1}
              value={assignment.scale}
              aria-label="Material tile size scale"
              onChange={(e) =>
                onApply({ ...assignment, scale: Number(e.target.value) })
              }
              className="w-full accent-[#1D4ED8]"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-700 mr-0.5">
              Rotate
            </span>
            {([0, 45, 90] as const).map((deg) => (
              <button
                key={deg}
                type="button"
                onClick={() => onApply({ ...assignment, rotationDeg: deg })}
                aria-pressed={assignment.rotationDeg === deg}
                className={`h-7 px-2 rounded-md border text-[11px] font-mono tabular-nums inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                  assignment.rotationDeg === deg
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <RotateCw className="w-3 h-3" aria-hidden="true" />
                {deg}°
              </button>
            ))}
            <button
              type="button"
              onClick={() => onApply(null)}
              className="ml-auto h-7 px-2 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-600 inline-flex items-center gap-1 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
            >
              <X className="w-3 h-3" aria-hidden="true" />
              Clear
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-700 mr-0.5">
              Tint
            </span>
            {TINTS.map((tint) => {
              const isActive = (assignment.tintHex ?? null) === tint.hex;
              return (
                <button
                  key={tint.name}
                  type="button"
                  title={tint.name}
                  aria-label={`Tint ${tint.name}`}
                  aria-pressed={isActive}
                  onClick={() => {
                    const next = { ...assignment };
                    if (tint.hex) next.tintHex = tint.hex;
                    else delete next.tintHex;
                    onApply(next);
                  }}
                  className={`h-6 w-6 rounded-full border inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                    isActive
                      ? 'border-[#1D4ED8] ring-1 ring-[#1D4ED8]'
                      : 'border-slate-300'
                  }`}
                  style={{
                    backgroundColor: tint.hex ?? '#FFFFFF',
                    backgroundImage: tint.hex
                      ? undefined
                      : 'linear-gradient(to top right, transparent 46%, #DC2626 46%, #DC2626 54%, transparent 54%)',
                  }}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
