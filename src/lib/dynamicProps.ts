/**
 * AutoCAD-style dynamic-block properties for EVERY library element (v17.70).
 *
 * Framework, not per-kind hand authoring: parameters are derived from the
 * element's category + kind, so all 320 library kinds are covered by
 * construction (see auditDynamicCoverage — any kind with no parameter is a
 * bug and the audit reports it).
 *
 * Where a parameter already has a real model field, it maps onto it so 2D
 * and 3D stay in sync:
 *   divisions        -> FacadeElement.divisions        (2D panes + Studio/old 3D)
 *   recess           -> FacadeElement.recessDepthInches (2D recess + 3D box + BOQ)
 *   depth            -> FacadeElement.depthShadow       (2D depth + 3D projection)
 *   flip             -> FacadeElement.mirrored          (2D + 3D)
 * Remaining parameters (density / openness / detail / lit) live in
 * FacadeElement.dynamicParams. v17.91 parity: density/openness/lit/detail,
 * visibility state and array repeat all render in 2D AND Studio/old 3D
 * (shared parity overlay + real array copies), so every parameter is
 * labelled 2D+3D.
 */
import {
  ELEMENT_CATEGORY_BY_KIND,
  ELEMENT_LIBRARY,
  clampDepthShadow,
  clampDivisions,
  clampRecessDepthInches,
  getDefaultDepthForKind,
  getDefaultDivisions,
  getDefaultRecessDepthInches,
  supportsDivisionsKind,
  supportsRecessKind,
  type ElementCategoryId,
  type ElementKind,
  type FacadeElement,
} from './elements';

export type DynamicScope = '2D+3D' | '2D+3D';

export interface DynamicParamDef {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  scope: DynamicScope;
  /** True for the parameter the blue ◆ stretch grip drags. */
  primary?: boolean;
}

const p = (
  id: string, label: string, min: number, max: number, step: number,
  unit: string, scope: DynamicScope, primary = false,
): DynamicParamDef => ({ id, label, min, max, step, unit, scope, primary });

const isLightKind = (k: string) => /light|lamp|sconce|led|washer/.test(k);
const isPlantKind = (k: string) =>
  /plant|tree|shrub|bougainvillea|planter|garden|lawn|hedge/.test(k);
const isScreenKind = (k: string) =>
  /jaali|screen|louver|fin|slat|grille|mesh|perforated|mashrabiya|eggcrate|voronoi|slotted-ladder|niche-bar/.test(k);

/** The 3 dynamic parameters every element gets, derived from category/kind. */
export function getDynamicParams(kind: ElementKind): DynamicParamDef[] {
  const cat: ElementCategoryId = ELEMENT_CATEGORY_BY_KIND[kind];
  const k = String(kind);

  // Primary count/density parameter (stretch grip).
  let primary: DynamicParamDef;
  const bossPrimary: Record<string, DynamicParamDef> = {
    'x-beam-wall-washer': p('density', 'Beam length', 2, 16, 1, '', '2D+3D', true),
    'voronoi-cnc-jali': p('density', 'Cell density', 2, 12, 1, '', '2D+3D', true),
    'circle-cutout-pilaster': p('density', 'Circle count', 1, 12, 1, '', '2D+3D', true),
    'slotted-ladder-pier': p('density', 'Slot count', 2, 16, 1, '', '2D+3D', true),
    'niche-bar-parapet': p('density', 'Niche count', 1, 10, 1, '', '2D+3D', true),
    't-post-glass-rail': p('density', 'T-post width', 2, 16, 1, '', '2D+3D', true),
    'scalloped-twin-arch-fascia': p('density', 'Arch count', 1, 6, 1, '', '2D+3D', true),
    'checkered-ramp-steps': p('density', 'Tile count', 2, 16, 1, '', '2D+3D', true),
  };
  if (bossPrimary[k]) primary = bossPrimary[k];
  else
  if (supportsDivisionsKind(kind)) {
    primary = p('divisions',
      cat === 'doors' ? 'Leaves / divisions' : 'Panes / divisions',
      1, 6, 1, '', '2D+3D', true);
  } else if (cat === 'railings-parapet') {
    primary = p('density', 'Post / bar density', 2, 24, 1, '', '2D+3D', true);
  } else if (cat === 'cladding-panels' || isScreenKind(k)) {
    primary = p('density', 'Pattern density', 2, 24, 1, '', '2D+3D', true);
  } else if (cat === 'gates-compound') {
    primary = p('density', 'Slat / bar count', 2, 24, 1, '', '2D+3D', true);
  } else if (cat === 'balconies' || cat === 'balcony-templates') {
    primary = p('density', 'Railing density', 2, 24, 1, '', '2D+3D', true);
  } else if (cat === 'structural-projections') {
    primary = p('density', 'Repeat count', 1, 16, 1, '', '2D+3D', true);
  } else if (cat === 'roof-terrace') {
    primary = p('density', 'Panel / rib count', 1, 16, 1, '', '2D+3D', true);
  } else if (isPlantKind(k)) {
    primary = p('density', 'Foliage density', 1, 16, 1, '', '2D+3D', true);
  } else if (isLightKind(k)) {
    primary = p('density', 'Light points', 1, 8, 1, '', '2D+3D', true);
  } else if (cat === 'depth-3d-look') {
    primary = p('density', 'Screen / detail density', 2, 24, 1, '', '2D+3D', true);
  } else if (cat === 'windows' || cat === 'doors') {
    primary = p('density', 'Mullion / panel count', 1, 12, 1, '', '2D+3D', true);
  } else {
    primary = p('density', 'Detail count', 1, 16, 1, '', '2D+3D', true);
  }

  // Depth parameter — real model field, drives 2D + 3D.
  const depth: DynamicParamDef = supportsRecessKind(kind)
    ? p('recess', 'Recess depth', 0, 72, 2, '"', '2D+3D')
    : p('depth', 'Projection depth', 0, 100, 1, '', '2D+3D');

  // Openness / lit / detail parameter (2D detail overlay).
  let third: DynamicParamDef;
  if (isLightKind(k) || /signboard|plaque/.test(k)) {
    third = p('lit', 'Glow / lit level', 0, 100, 5, '%', '2D+3D');
  } else if (isPlantKind(k)) {
    third = p('detail', 'Growth / fullness', 0, 100, 5, '%', '2D+3D');
  } else if (cat === 'windows' || cat === 'doors' || cat === 'gates-compound' ||
             cat === 'balconies' || cat === 'balcony-templates' || cat === 'depth-3d-look') {
    third = p('openness', 'Openness', 0, 100, 5, '%', '2D+3D');
  } else if (cat === 'cladding-panels' || cat === 'railings-parapet' || isScreenKind(k)) {
    third = p('openness', 'See-through openness', 0, 100, 5, '%', '2D+3D');
  } else {
    third = p('detail', 'Detail level', 0, 100, 5, '%', '2D+3D');
  }

  return [primary, depth, third];
}

export function getDynamicDefault(kind: ElementKind, def: DynamicParamDef): number {
  switch (def.id) {
    case 'divisions': return getDefaultDivisions(kind) ?? 2;
    case 'recess': return getDefaultRecessDepthInches(kind);
    case 'depth': return getDefaultDepthForKind(kind);
    case 'density': return ({ 'x-beam-wall-washer': 8, 'voronoi-cnc-jali': 5, 'circle-cutout-pilaster': 5, 'slotted-ladder-pier': 8, 'niche-bar-parapet': 4, 't-post-glass-rail': 8, 'scalloped-twin-arch-fascia': 2, 'checkered-ramp-steps': 6 } as Record<string, number>)[kind] ?? 8;
    case 'openness': return 0;
    case 'lit': return 60;
    case 'detail': return 50;
    default: return def.min;
  }
}

export function clampDynamicValue(def: DynamicParamDef, value: number): number {
  if (!Number.isFinite(value)) return def.min;
  const stepped = Math.round(value / def.step) * def.step;
  return Math.min(def.max, Math.max(def.min, stepped));
}

export function getDynamicValue(el: FacadeElement, def: DynamicParamDef): number {
  let raw: number | undefined;
  if (def.id === 'divisions') raw = el.divisions;
  else if (def.id === 'recess') raw = el.recessDepthInches;
  else if (def.id === 'depth') raw = el.depthShadow;
  else raw = el.dynamicParams?.[def.id];
  return clampDynamicValue(def, raw ?? getDynamicDefault(el.kind, def));
}

/** True once the user has actually set this parameter (overlay only then,
 *  so untouched presets render exactly as before). */
export function isDynamicSet(el: FacadeElement, def: DynamicParamDef): boolean {
  if (def.id === 'divisions') return el.divisions !== undefined;
  if (def.id === 'recess') return el.recessDepthInches !== undefined;
  if (def.id === 'depth') return el.depthShadow !== undefined;
  return el.dynamicParams?.[def.id] !== undefined;
}

/** Patch that sets one dynamic parameter, mapping onto real fields. */
export function patchForDynamic(
  el: FacadeElement, def: DynamicParamDef, value: number,
): Partial<FacadeElement> {
  const v = clampDynamicValue(def, value);
  if (def.id === 'divisions') return { divisions: clampDivisions(v) };
  if (def.id === 'recess') return { recessDepthInches: clampRecessDepthInches(v) };
  if (def.id === 'depth') return { depthShadow: clampDepthShadow(v) };
  return { dynamicParams: { ...(el.dynamicParams ?? {}), [def.id]: v } };
}

/* ---------------- Visibility states (▶ grip) ---------------- */

export function getDynamicStates(kind: ElementKind): readonly string[] {
  const cat = ELEMENT_CATEGORY_BY_KIND[kind];
  const k = String(kind);
  if (isLightKind(k)) return ['Lit', 'Unlit', 'Accent'];
  if (isPlantKind(k)) return ['Full', 'Trimmed', 'Accent'];
  if (cat === 'windows') return ['Standard', 'Open', 'Curtains', 'Minimal'];
  if (cat === 'doors' || cat === 'gates-compound') return ['Closed', 'Open', 'Accent', 'Minimal'];
  if (cat === 'balconies' || cat === 'balcony-templates') return ['Standard', 'Planted', 'Lit', 'Minimal'];
  if (isScreenKind(k) || cat === 'cladding-panels' || cat === 'railings-parapet')
    return ['Standard', 'Open screen', 'Accent', 'Minimal'];
  return ['Standard', 'Accent', 'Lit', 'Minimal'];
}

export function getDynamicState(el: FacadeElement): string {
  const states = getDynamicStates(el.kind);
  return el.dynamicState && states.includes(el.dynamicState)
    ? el.dynamicState
    : states[0];
}

export function nextDynamicState(el: FacadeElement): string {
  const states = getDynamicStates(el.kind);
  const i = states.indexOf(getDynamicState(el));
  return states[(i + 1) % states.length];
}

export const MIN_DYNAMIC_ARRAY = 1;
export const MAX_DYNAMIC_ARRAY = 6;
export function clampDynamicArray(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_DYNAMIC_ARRAY, Math.max(MIN_DYNAMIC_ARRAY, Math.round(value)));
}

/* ---------------- Coverage audit ---------------- */

export interface DynamicCoverage {
  total: number;
  covered: number;
  uncovered: string[];
  perCategory: Record<string, { total: number; covered: number }>;
}

export function auditDynamicCoverage(): DynamicCoverage {
  const perCategory: DynamicCoverage['perCategory'] = {};
  const uncovered: string[] = [];
  for (const item of ELEMENT_LIBRARY) {
    const cat = ELEMENT_CATEGORY_BY_KIND[item.kind];
    perCategory[cat] ??= { total: 0, covered: 0 };
    perCategory[cat].total += 1;
    const params = getDynamicParams(item.kind);
    const ok = params.length >= 3 &&
      params.some((d) => d.primary) &&
      getDynamicStates(item.kind).length >= 2;
    if (ok) perCategory[cat].covered += 1;
    else uncovered.push(item.kind);
  }
  return {
    total: ELEMENT_LIBRARY.length,
    covered: ELEMENT_LIBRARY.length - uncovered.length,
    uncovered,
    perCategory,
  };
}

/** Array repeat copies (v17.91): real copies offset right, same spacing
 *  in 2D, Studio 3D, old 3D and exports. Copy 0 is the element itself
 *  (dynamicArray reset to 1 so builders never recurse). */
export function arrayCopies(el: FacadeElement): FacadeElement[] {
  const n = clampDynamicArray(el.dynamicArray ?? 1);
  if (n <= 1) return [el];
  const gapInches = Math.max(3, el.widthInches * 0.08);
  return Array.from({ length: n }, (_, i) => ({
    ...el,
    id: i === 0 ? el.id : `${el.id}-array-${i}`,
    xInches: el.xInches + i * (el.widthInches + gapInches),
    dynamicArray: 1,
  }));
}
