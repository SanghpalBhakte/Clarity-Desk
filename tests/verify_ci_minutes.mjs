// CI minutes (retro 2026-11-29): GitHub Free includes 2,000 Actions minutes a month; running out
// silently stopped every merge. scripts/ci-minutes.mjs reads this month's minutes from the billing
// report (exact) or adds up run times (estimate). This checks the two readers on sample data.
import { fromBilling, fromRuns, LIMIT } from '../scripts/ci-minutes.mjs';

let fails = 0;
const check = (name, ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${msg}`}`); if (!ok) fails++; };

check('limit is the Free plan\'s 2,000', LIMIT === 2000, `got ${LIMIT}`);

const billing = { usageItems: [
  { product: 'actions', unitType: 'Minutes', repositoryName: 'Clarity-Desk', quantity: 100.4 },
  { product: 'actions', unitType: 'Minutes', repositoryName: 'Clarity-Desk', quantity: 50.2 },
  { product: 'actions', unitType: 'Minutes', repositoryName: 'Other', quantity: 900 },
  { product: 'actions', unitType: 'GigabyteHours', repositoryName: 'Clarity-Desk', quantity: 7 },
  { product: 'packages', unitType: 'Minutes', repositoryName: 'Clarity-Desk', quantity: 3 },
] };
check('billing: Actions minutes of every repo (the 2,000 is per account)', fromBilling(billing) === 1051, `got ${fromBilling(billing)}`);
check('billing: empty report is 0', fromBilling({ usageItems: [] }) === 0, `got ${fromBilling({ usageItems: [] })}`);
check('billing: unreadable report is null', fromBilling({}) === null, `got ${fromBilling({})}`);

const runs = [
  '2026-11-28T01:30:00Z\t2026-11-28T01:40:30Z',   // 10.5 min, billed as 11
  '2026-11-28T02:00:00Z\t2026-11-28T02:00:20Z',   // 20 s, billed as 1
  '\t2026-11-28T03:00:00Z',                       // never started: 0
  '',
];
check('runs: each run rounded up to the minute', fromRuns(runs.join('\n')) === 12, `got ${fromRuns(runs.join('\n'))}`);
check('runs: no runs is 0', fromRuns('') === 0, `got ${fromRuns('')}`);

if (fails) process.exit(1);
console.log('CI minutes checks passed.');
