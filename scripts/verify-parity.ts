/** Phase 6 parity gate: BOQ + schema + DXF layers across 4 flagship presets. */
import { buildStarterPreset, type PresetId } from '../src/lib/presets';
import { computeElevationModel } from '../src/lib/elevation';
import { buildBoqSummary, ELEMENT_MARK_PREFIX } from '../src/lib/boq';
import { buildElevationDxf, DXF_LAYER_NAMES } from '../src/lib/exportDxf';
import { ELEMENT_LIBRARY } from '../src/lib/elements';
import { getElementSchema } from '../src/lib/elementSchema';
import { buildEstimate, DEFAULT_ESTIMATE_RATES, resolveEstimateLineAmount } from '../src/lib/estimate';

const ids: PresetId[] = ['modern-30ft-duplex','curved-oculus-villa','arched-portal-residence','contemporary-metal-screen-home'];
let fail = 0;
const check = (ok: boolean, msg: string) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail++; };

// Library / prefixes unique
const prefixes = Object.values(ELEMENT_MARK_PREFIX);
check(new Set(prefixes).size === prefixes.length, `BOQ prefixes unique ${prefixes.length}`);
check(ELEMENT_LIBRARY.length === prefixes.length, `library ${ELEMENT_LIBRARY.length} == prefixes ${prefixes.length}`);

for (const id of ids) {
  const b = buildStarterPreset(id, 30);
  const model = computeElevationModel(30, b.upperFloors);
  const boq = buildBoqSummary(b.elements, model);
  const marks = boq.rows.flatMap(r => r.marks);
  check(new Set(marks).size === marks.length, `${id} BOQ marks unique (${marks.length})`);
  const typeSum = boq.totalsByType.reduce((a, t) => a + t.totalAreaSqFt, 0);
  const finSum = boq.totalsByFinish.reduce((a, t) => a + t.totalAreaSqFt, 0);
  check(Math.abs(typeSum - boq.totalAreaSqFt) < 0.01 && Math.abs(finSum - boq.totalAreaSqFt) < 0.01,
    `${id} BOQ totals reconcile type=${typeSum.toFixed(2)} finish=${finSum.toFixed(2)} grand=${boq.totalAreaSqFt.toFixed(2)}`);
  for (const el of b.elements) {
    const s = getElementSchema(el);
    if (!(s.bounds.widthInches > 0 && s.bounds.heightInches > 0)) check(false, `${id} schema bounds ${el.kind}`);
  }
  const dxf = buildElevationDxf(model, b.parapetStyle, b.elements);
  for (const layer of DXF_LAYER_NAMES) check(dxf.includes(layer), `${id} DXF layer ${layer}`);
  check(dxf.length > 5000, `${id} DXF size ${dxf.length}`);
  const est = buildEstimate(b.elements, DEFAULT_ESTIMATE_RATES);
  check(est.grandTotal > 0, `${id} estimate ₹${est.grandTotal}`);
}
check(resolveEstimateLineAmount('architectural-sheet-frame', 1, 100, 1500, 'unit').amountInr === 0, 'sheet-frame non-billable ₹0');
check(resolveEstimateLineAmount('car-silhouette', 1, 50, 1500, 'unit').amountInr === 0, 'car non-billable ₹0');
check(resolveEstimateLineAmount('timber-oculus-slat-screen', 1, 10, 180, 'sqft').amountInr === 8500, 'oculus hero rate 850/sqft');
console.log(fail ? `PARITY FAILURES: ${fail}` : 'PARITY ALL PASS');
process.exit(fail ? 1 : 0);
