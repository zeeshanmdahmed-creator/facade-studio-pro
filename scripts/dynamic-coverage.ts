import { auditDynamicCoverage, getDynamicParams, getDynamicStates } from '../src/lib/dynamicProps';
import { ELEMENT_LIBRARY } from '../src/lib/elements';
const audit = auditDynamicCoverage();
console.log(JSON.stringify(audit, null, 2));
for (const kind of ['window','door','main-gate','balcony','tpl-balcony-glass-rail','ms-vertical-railing','jaali-screen','solar-panel','vertical-fin','wall-light','jharokha-balcony'] as const) {
  console.log(kind, getDynamicParams(kind).map(d=>`${d.id}:${d.label}[${d.scope}]`).join(' | '), 'states:', getDynamicStates(kind).join('/'));
}
console.log('library', ELEMENT_LIBRARY.length);
if (audit.uncovered.length) process.exit(1);
