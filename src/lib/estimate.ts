import { computeElementAreaSqFt } from './boq';
import {
  ELEMENT_CATEGORIES,
  ELEMENT_CATEGORY_BY_KIND,
  ElementCategoryId,
  ElementKind,
  FacadeElement,
  getElementDefinition,
} from './elements';

/**
 * Estimate with rates (Hyderabad defaults, editable in the UI).
 * Quantities come from placed elements: unit-priced categories count
 * elements, area-priced categories sum computeElementAreaSqFt.
 */


/** Presentation/context graphics excluded from construction cost estimates. */
export const NON_BILLABLE_KINDS: ReadonlySet<ElementKind> = new Set<ElementKind>([
  'architectural-sheet-frame',
  'car-silhouette',
  'scooter-silhouette',
  'scale-figure',
  'neighbour-silhouettes',
  'dappled-tree-shadow',
]);

/** Default Indian exterior market rates (INR/sq ft, supply + install) for hero elements. */
export const HERO_ELEMENT_RATE_SQFT_INR: Partial<Record<ElementKind, number>> = {
  'staircase-interior-glazing': 680,
  'timber-oculus-slat-screen': 850,
  'angled-bifold-shutters': 950,
  'curved-rcc-c-frame': 420,
  'interlocking-l-frame-band': 360,
  'arched-portal-compound-gate': 720,
  'cascading-balcony-planter': 380,
  'pill-arch-stone-window': 780,
  'perspective-driveway-apron': 185,
  'architectural-sheet-frame': 0,
};

export function resolveEstimateLineAmount(
  kind: ElementKind,
  qty: number,
  totalAreaSqFt: number,
  categoryRate: number,
  categoryUnit: 'sqft' | 'unit' = 'sqft'
): { billable: boolean; rate: number; unit: 'sqft' | 'unit'; amountInr: number } {
  if (NON_BILLABLE_KINDS.has(kind)) {
    return { billable: false, rate: 0, unit: categoryUnit, amountInr: 0 };
  }
  const heroRateSqFt = HERO_ELEMENT_RATE_SQFT_INR[kind];
  if (heroRateSqFt !== undefined) {
    return { billable: true, rate: heroRateSqFt, unit: 'sqft', amountInr: Math.round(totalAreaSqFt * heroRateSqFt) };
  }
  const amount = categoryUnit === 'unit' ? Math.round(qty * categoryRate) : Math.round(totalAreaSqFt * categoryRate);
  return { billable: true, rate: categoryRate, unit: categoryUnit, amountInr: amount };
}

export type EstimateRateBasis = 'unit' | 'area';

export interface EstimateRate {
  categoryId: ElementCategoryId;
  label: string;
  basis: EstimateRateBasis;
  /** ₹ per unit, or ₹ per sq ft when basis is 'area' */
  rate: number;
}

export const ESTIMATE_RATES_KEY = 'facade-studio-pro:estimate-rates:v1';

export const DEFAULT_ESTIMATE_RATES: readonly EstimateRate[] = [
  { categoryId: 'windows', label: 'Windows', basis: 'unit', rate: 4500 },
  { categoryId: 'doors', label: 'Doors', basis: 'unit', rate: 12000 },
  { categoryId: 'gates-compound', label: 'Gates & Compound', basis: 'unit', rate: 15000 },
  { categoryId: 'balconies', label: 'Balconies', basis: 'unit', rate: 18000 },
  { categoryId: 'balcony-templates', label: 'Balcony Templates', basis: 'unit', rate: 22000 },
  { categoryId: 'railings-parapet', label: 'Railings & Parapet', basis: 'unit', rate: 2500 },
  { categoryId: 'cladding-panels', label: 'Cladding & Panels', basis: 'area', rate: 180 },
  { categoryId: 'roof-terrace', label: 'Roof & Terrace', basis: 'area', rate: 350 },
  { categoryId: 'structural-projections', label: 'Structural & Projections', basis: 'area', rate: 250 },
  { categoryId: 'extras', label: 'Extras', basis: 'unit', rate: 1500 },
] as const;

export function loadEstimateRates(): EstimateRate[] {
  const defaults: EstimateRate[] = DEFAULT_ESTIMATE_RATES.map((r) => ({ ...r }));
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(ESTIMATE_RATES_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return defaults;
    return defaults.map((d) => {
      const v = Number((parsed as Record<string, unknown>)[d.categoryId]);
      return Number.isFinite(v) && v >= 0 ? { ...d, rate: Math.round(v) } : d;
    });
  } catch {
    return defaults;
  }
}

export function saveEstimateRates(rates: readonly EstimateRate[]): void {
  if (typeof window === 'undefined') return;
  try {
    const obj: Record<string, number> = {};
    for (const r of rates) obj[r.categoryId] = r.rate;
    window.localStorage.setItem(ESTIMATE_RATES_KEY, JSON.stringify(obj));
  } catch {
    // Ignore storage quota / private-mode restrictions silently
  }
}

export interface EstimateLine {
  categoryId: ElementCategoryId;
  label: string;
  basis: EstimateRateBasis;
  qty: number;
  totalAreaSqFt: number;
  /** Billable quantity: count for unit, sq ft for area */
  billQty: number;
  billUnit: string;
  rate: number;
  lineTotal: number;
  /** Distinct element kinds in this category, for the detail column */
  kinds: string[];
}

export interface EstimateSummary {
  lines: EstimateLine[];
  grandTotal: number;
  totalQty: number;
}

export function buildEstimate(
  elements: readonly FacadeElement[],
  rates: readonly EstimateRate[]
): EstimateSummary {
  const rateByCat = new Map(rates.map((r) => [r.categoryId, r]));
  const byCat = new Map<
    ElementCategoryId,
    { qty: number; area: number; billableQty: number; billableArea: number; amount: number; kinds: Map<string, number> }
  >();
  for (const el of elements) {
    const cat = ELEMENT_CATEGORY_BY_KIND[el.kind];
    const rateRow = rateByCat.get(cat);
    const { areaSqFt } = computeElementAreaSqFt(el.widthInches, el.heightInches);
    let entry = byCat.get(cat);
    if (!entry) {
      entry = { qty: 0, area: 0, billableQty: 0, billableArea: 0, amount: 0, kinds: new Map() };
      byCat.set(cat, entry);
    }
    const resolved = resolveEstimateLineAmount(
      el.kind, 1, areaSqFt, rateRow?.rate ?? 0,
      rateRow?.basis === 'area' ? 'sqft' : 'unit'
    );
    entry.qty += 1;
    entry.area += areaSqFt;
    if (resolved.billable) {
      entry.billableQty += 1;
      entry.billableArea += areaSqFt;
      entry.amount += resolved.amountInr;
    }
    const name = getElementDefinition(el.kind).name + (resolved.billable ? '' : ' (non-billable ₹0)');
    entry.kinds.set(name, (entry.kinds.get(name) ?? 0) + 1);
  }

  const lines: EstimateLine[] = [];
  let grandTotal = 0;
  let totalQty = 0;
  for (const catDef of ELEMENT_CATEGORIES) {
    const entry = byCat.get(catDef.id);
    if (!entry) continue;
    const rateRow = rateByCat.get(catDef.id);
    if (!rateRow) continue;
    const billQty = rateRow.basis === 'area' ? entry.billableArea : entry.billableQty;
    const lineTotal = entry.amount;
    grandTotal += lineTotal;
    totalQty += entry.qty;
    lines.push({
      categoryId: catDef.id,
      label: catDef.label,
      basis: rateRow.basis,
      qty: entry.qty,
      totalAreaSqFt: entry.area,
      billQty,
      billUnit: rateRow.basis === 'area' ? 'sq ft' : 'nos',
      // Blended effective rate when hero per-sq-ft rates mix into the category.
      rate: billQty > 0 ? Math.round(lineTotal / billQty) : 0,
      lineTotal,
      kinds: Array.from(entry.kinds.entries()).map(
        ([name, n]) => (n > 1 ? `${name} × ${n}` : name)
      ),
    });
  }

  return { lines, grandTotal, totalQty };
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsvLine(cells: readonly (string | number)[]): string {
  return cells.map(escapeCsvCell).join(',');
}

export function buildEstimateCsvContent(summary: EstimateSummary): string {
  const lines: string[] = [
    toCsvLine(['Category', 'Basis', 'Qty (nos)', 'Area (sq ft)', 'Rate (INR)', 'Amount (INR)']),
  ];
  for (const line of summary.lines) {
    lines.push(
      toCsvLine([
        line.label,
        line.basis === 'area' ? 'per sq ft' : 'per unit',
        line.qty,
        line.totalAreaSqFt.toFixed(2),
        line.rate,
        line.lineTotal,
      ])
    );
  }
  lines.push(
    toCsvLine(['GRAND TOTAL', '', summary.totalQty, '', '', summary.grandTotal])
  );
  return lines.join('\r\n');
}

export function exportEstimateToCsv(summary: EstimateSummary, filename: string): void {
  const csv = buildEstimateCsvContent(summary);
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
