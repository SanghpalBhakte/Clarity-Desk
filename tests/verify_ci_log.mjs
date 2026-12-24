// npm run test:ci-log (scripts/ci-log.mjs): keeps only the failing lines of a CI job log.
import { failures, noFailedJob } from '../scripts/ci-log.mjs';

let fails = 0;
const check = (name, ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${msg}`}`); if (!ok) fails++; };

const log = [
  '\uFEFF2026-12-17T00:47:37.7007296Z Current runner version: 2.338.2',
  ...Array.from({ length: 50 }, (_, i) => `2026-12-17T00:48:00.0000000Z setup line ${i}`),
  '2026-12-17T00:50:01.0000000Z   ✓  [chromium-desktop] › tests/pwa-smoke.spec.ts:10:1 › loads',
  '2026-12-17T00:50:02.0000000Z   ✘  [chromium-desktop] › tests/paste-circular.spec.ts:33:1 › a pasted circular is reviewed first',
  '2026-12-17T00:50:02.1000000Z     \x1b[31mError: expect(locator).toHaveText(expected)\x1b[39m',
  '2026-12-17T00:50:02.2000000Z     Expected: "Due Fri 20 Dec"',
  '2026-12-17T00:50:02.3000000Z     Received: "Due Thu 24 Dec"',
  ...Array.from({ length: 20 }, (_, i) => `2026-12-17T00:50:03.0000000Z more passing ${i}`),
  '2026-12-17T00:51:00.0000000Z   1 failed',
  '2026-12-17T00:51:01.0000000Z ##[error]Process completed with exit code 1.',
].join('\n');

const out = failures(log);
const text = out.join('\n');
check('keeps the failing test name', text.includes('✘  [chromium-desktop] › tests/paste-circular.spec.ts:33:1'), text);
check('keeps the expected and received values', text.includes('Expected: "Due Fri 20 Dec"') && text.includes('Received: "Due Thu 24 Dec"'), text);
check('keeps the summary and the error line', text.includes('1 failed') && text.includes('##[error]Process completed'), text);
check('drops setup noise', !text.includes('setup line 10') && !text.includes('runner version'), text);
check('strips timestamps and colour codes', !/\d{4}-\d\d-\d\dT/.test(text) && !text.includes('\x1b['), text);
check('marks the gap between failure blocks', out.includes('...'), text);
check('much shorter than the log', out.length < 25, `${out.length} lines`);
check('a passing log gives nothing', failures('2026-12-17T00:50:01.0Z   ✓ ok\n2026-12-17T00:50:01.0Z   14 passed').length === 0, 'expected no lines');

check('a run that failed before any job started says so', /no job ever started/.test(noFailedJob('1', 'failure', 0)), noFailedJob('1', 'failure', 0));
check('a cancelled run is not reported as fine', /cancelled/.test(noFailedJob('1', 'cancelled', 6)), noFailedJob('1', 'cancelled', 6));
check('a passing or unfinished run reads as no failed job', ['success', ''].every((c) => noFailedJob('1', c, 6) === 'Run 1: no failed job.'), noFailedJob('1', '', 6));

if (fails) { console.log(`\n${fails} check(s) failed`); process.exit(1); }
console.log('\nAll ci-log checks passed');
