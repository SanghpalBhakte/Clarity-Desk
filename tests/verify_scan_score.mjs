import { scoreScan } from './helpers/scan-score.mjs';

// The strict timetable score, checked on a made-up sheet where every answer is known.
// The kit's older score calls "DSA 6103CR" right and never looks at Ready or Check.
let failed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : `: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`}`);
  if (!ok) failed++;
};

const sheet = {
  periods: [
    { period: 1, type: 'class', start: '9:00 AM', end: '10:00 AM' },
    { period: 2, type: 'class', start: '10:00 AM', end: '11:00 AM' },
    { period: 3, type: 'break', start: '11:00 AM', end: '11:30 AM' },
    { period: 4, type: 'class', start: '11:30 AM', end: '12:30 PM' }
  ],
  aliases: { DSA: ['Data Structures and Algorithms'], DE: ['Digital Electronics'] },
  grid: {
    monday: [
      { periods: [1, 2], entries: [{ subject_abbr: 'DSA', batch: 'B1' }, { subject_abbr: 'DE', batch: 'B2' }] },
      { periods: [4], entries: [{ subject_abbr: 'DE' }] }
    ]
  }
};
const row = (subject, time, end, more = {}) => ({ day: 'Mon', subject, time, end, batches: [], type: 'lab', status: 'Ready', ...more });
const verdict = (...rows) => scoreScan(sheet, rows).rows.map(r => r.verdict);

check('a clean name at the right time is right', verdict(row('DSA', '09:00', '11:00')), ['right']);
check('the full name is right too', verdict(row('Data Structures and Algorithms Lab', '09:00', '11:00')), ['right']);
check('a room stuck in the name is untidy', verdict(row('DSA 6103CR', '09:00', '11:00')), ['untidy']);
check('two classes in one name is joined', verdict(row('DSA 6103 DE 6104', '09:00', '11:00')), ['joined']);
check('a two-hour class cut to one hour is too short', verdict(row('DSA', '09:00', '10:00')), ['too short']);
check('the right class at the wrong hour is wrong', verdict(row('DSA', '11:30', '12:30')), ['wrong class']);
check('a name from nowhere is wrong', verdict(row('Lorem', '09:00', '11:00')), ['wrong name']);
check('a class in the break is extra', verdict(row('Lorem', '11:00', '11:30')), ['extra']);
check('breaks are not scored', verdict(row('Recess', '11:00', '11:30', { type: 'off', status: 'Off' })), []);

const s = scoreScan(sheet, [
  row('DSA', '09:00', '11:00', { batches: ['B1'] }),
  row('DE', '09:00', '11:00', { batches: ['B3'], status: 'Check' }),
  row('Lorem', '11:30', '12:30')
]);
check('hours: 2 labs of 2 hours and 1 lecture', [s.hours, s.right, s.untidy], [5, 4, 0]);
check('a wrong row that says Ready is counted on its own', [s.wrongReady, s.wrongMarked, s.rightMarked], [1, 0, 1]);
check('lab groups are compared', s.groups, { right: 1, of: 2 });
check('two rows cannot fill the same hour twice', scoreScan(sheet, [row('DE', '11:30', '12:30'), row('DE', '11:30', '12:30')]).right, 1);
// One subject for two lab groups in the same hour.
const pair = { ...sheet, grid: { monday: [{ periods: [1, 2], entries: [{ subject_abbr: 'DSA', batch: 'B1' }, { subject_abbr: 'DSA', batch: 'B2' }] }] } };
const dsa = (...batches) => row('DSA', '09:00', '11:00', { batches });
check('lab groups count in either order', scoreScan(pair, [dsa('B2'), dsa('B1')]).groups, { right: 2, of: 2 });
check('a row with an extra lab group is not right', scoreScan(pair, [dsa('B1', 'B2'), dsa('B2')]).groups, { right: 1, of: 2 });
check('nothing read', [scoreScan(sheet, []).right, scoreScan(sheet, []).wrongReady], [0, 0]);

if (failed) { console.error(`${failed} failed`); process.exit(1); }
