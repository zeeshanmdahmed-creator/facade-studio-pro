import { BoqScheduleRow, BoqSummary, buildBoqSummary } from './boq';
import { ELEMENT_CATEGORY_BY_KIND, FacadeElement } from './elements';
import {
  EstimateRate,
  EstimateRateBasis,
  loadEstimateRates,
} from './estimate';

/**
 * Priced BOQ (Stage 11) — Akil's table: every BOQ row carries a unit,
 * an editable rate and an amount, so the BOQ itself totals like an
 * estimate. Quantities come from the placed elements (buildBoqSummary);
 * the default rate for a row is the category rate from the Estimate
 * (area-priced categories bill per sq ft, the rest per nos), and any
 * row rate Zeeshan/Akil edits is saved per row signature
 * (kind | size | finish) and reused next time.
 */

export const BOQ_RATES_KEY = 'facade-studio-pro:boq-rates:v1';

export type BoqRateOverrides = Record<string, number>;

export function boqRowKey(
  row: Pick<BoqScheduleRow, 'kind' | 'sizeLabel' | 'finishLabel'>
): string {
  return `${row.kind}|${row.sizeLabel}|${row.finishLabel}`;
}

export function loadBoqRateOverrides(): BoqRateOverrides {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(BOQ_RATES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: BoqRateOverrides = {};
    for (const [k, v] of Object.entries(parsed)) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) out[k] = Math.round(n);
    }
    return out;
  } catch {
    return {};
  }
}

export function saveBoqRateOverrides(overrides: BoqRateOverrides): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BOQ_RATES_KEY, JSON.stringify(overrides));
  } catch {
    /* storage unavailable — rates still apply for this session */
  }
}

export interface PricedBoqRow extends BoqScheduleRow {
  key: string;
  basis: EstimateRateBasis;
  /** 'sq ft' or 'nos' */
  unit: string;
  /** Billable quantity: total area for area rows, qty for unit rows */
  billQty: number;
  /** Rs per unit / per sq ft (editable) */
  rate: number;
  /** True when the rate is a saved row override, not the category rate */
  rateIsOverride: boolean;
  amount: number;
}

export interface PricedBoq {
  rows: PricedBoqRow[];
  totalQty: number;
  totalAreaSqFt: number;
  grandTotal: number;
}

export function priceBoq(
  summary: BoqSummary,
  categoryRates: readonly EstimateRate[],
  overrides: BoqRateOverrides
): PricedBoq {
  const rateByCat = new Map(categoryRates.map((r) => [r.categoryId, r]));
  let grandTotal = 0;
  const rows = summary.rows.map((row) => {
    const catRate = rateByCat.get(ELEMENT_CATEGORY_BY_KIND[row.kind]);
    const basis: EstimateRateBasis = catRate?.basis ?? 'unit';
    const key = boqRowKey(row);
    const override = overrides[key];
    const rate =
      override !== undefined && Number.isFinite(override)
        ? Math.max(0, Math.round(override))
        : (catRate?.rate ?? 0);
    const billQty = basis === 'area' ? row.totalAreaSqFt : row.qty;
    const amount = Math.round(billQty * rate);
    grandTotal += amount;
    return {
      ...row,
      key,
      basis,
      unit: basis === 'area' ? 'sq ft' : 'nos',
      billQty,
      rate,
      rateIsOverride: override !== undefined,
      amount,
    };
  });
  return {
    rows,
    totalQty: summary.totalQty,
    totalAreaSqFt: summary.totalAreaSqFt,
    grandTotal,
  };
}

/** Convenience: elements -> priced BOQ with saved rates. */
export function buildPricedBoq(
  elements: readonly FacadeElement[],
  categoryRates: readonly EstimateRate[] = loadEstimateRates(),
  overrides: BoqRateOverrides = loadBoqRateOverrides()
): PricedBoq {
  return priceBoq(buildBoqSummary(elements), categoryRates, overrides);
}
