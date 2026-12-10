// ==================================================================
// Clarity Desk: ONE PLACE FOR ATTENDANCE GUIDANCE
// ==================================================================
// getSubjectAttendance / getOverallAttendance hand back finished guidance
// (`guidance`, and for a subject `next.go` / `next.skip` for "Can I skip
// this?"), worked out the ERP way: held = Present + Absent + Not Entered
// (+ leave, + waiting OD). Callers (Today, Briefing, Ask Desk, the skip
// sheet) read it instead of adding up the numbers again. Tested through
// that interface, and through Ask Desk's real answer.
// ==================================================================
import { loadApp } from './app-loader.mjs';

let failed = 0;
const check = (label, ok, detail = '') => {
  if (ok) console.log(`  ok   ${label}`);
  else { failed++; console.log(`  FAIL ${label}${detail ? `\n       ${detail}` : ''}`); }
};

// Monday: Discrete Mathematics CD101 10:00-11:00. Clock: Tue 10 Nov 2026.
const CLASSES = [{ subject: 'Discrete Mathematics', code: 'CD101', time: '10:00', end: '11:00', type: 'Lecture' }];
const TT = { 0: [], 1: CLASSES, 2: [], 3: [], 4: [], 5: [], 6: [] };
const baseline = (present, absent, notEntered) => ({
  CD101: {
    subjectName: 'Discrete Mathematics', subjectCode: 'CD101', present, absent, leave: 0, notEntered,
    totalSessions: 60, updatedAt: '2026-11-10T04:00:00.000Z', figuresUpTo: '2026-11-10'
  }
});
const storeFor = (b) => ({
  cos_attendance: '{}',
  cos_attendance_baseline: JSON.stringify(b),
  cos_attendance_live: '{}',
  cos_custom_timetable: JSON.stringify(TT),
  cos_timetable_choice: JSON.stringify('custom'),
  cos_att_v2_state: JSON.stringify({ mode: 'v2', decidedAt: '2026-10-01T00:00:00.000Z' })
});
const NAMES = ['getSubjectList', 'getSubjectAttendance', 'getOverallAttendance', 'computeNowGuidance', 'getAttendanceTarget', 'ClarityAssistant'];

// 18 present, 4 absent, 3 Not Entered: the ERP shows 18 of 25 = 72%.
// Reaching 75% takes 3 classes in a row. Leaving Not Entered out (18 of 22)
// would wrongly say 81.82%, safe.
{
  const app = loadApp(NAMES, { store: storeFor(baseline(18, 4, 3)) });
  const subj = app.getSubjectList().find(s => s.code === 'CD101');
  const a = app.getSubjectAttendance(subj);
  check('subject counts held = P + A + NE', a.held === 25 && a.attended === 18, `held ${a.held}, attended ${a.attended}`);
  check('subject guidance is on the ERP numbers', a.guidance && a.guidance.isSafe === false && a.guidance.classesToAttend === 3 && a.guidance.pctLabel === '72.00',
    JSON.stringify(a.guidance));
  check('next.go counts one more class attended', a.next && a.next.go.attended === 19 && a.next.go.held === 26, JSON.stringify(a.next && a.next.go));
  check('next.skip counts one more class missed', a.next && a.next.skip.attended === 18 && a.next.skip.held === 26 && a.next.skip.isSafe === false,
    JSON.stringify(a.next && a.next.skip));

  const o = app.getOverallAttendance();
  const g = app.computeNowGuidance(o.attended, o.total, app.getAttendanceTarget());
  check('overall guidance matches computeNowGuidance on the same totals',
    o.guidance && o.guidance.isSafe === g.isSafe && o.guidance.classesToAttend === g.classesToAttend && o.guidance.safeSkips === g.safeSkips,
    `${JSON.stringify(o.guidance)} vs ${JSON.stringify(g)}`);

  const html = String(app.ClarityAssistant.respond('which subjects are at risk'));
  check('Ask Desk lists the subject as at risk with 3 classes to attend', /Discrete Mathematics/.test(html) && /next 3 classes/.test(html) && !/Safe Zone/.test(html), html);
}

// Safe edge: 30 of 40 is exactly 75%. Going keeps it safe (31 of 41, still
// nothing to miss: 31 of 42 is under); skipping puts it at 30 of 41, under.
{
  const app = loadApp(NAMES, { store: storeFor(baseline(30, 10, 0)) });
  const a = app.getSubjectAttendance(app.getSubjectList().find(s => s.code === 'CD101'));
  check('on the line: guidance safe, nothing to miss', a.guidance.isSafe === true && a.guidance.safeSkips === 0, JSON.stringify(a.guidance));
  check('on the line: skipping the next one is under the rule', a.next.skip.isSafe === false, JSON.stringify(a.next.skip));
  check('on the line: going stays safe, still none to miss', a.next.go.isSafe === true && a.next.go.safeSkips === 0, JSON.stringify(a.next.go));
}

// Nothing saved: guidance says "getting started", no what-if.
{
  const app = loadApp(NAMES, { store: { ...storeFor({}), cos_custom_timetable: JSON.stringify({ 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] }) } });
  const o = app.getOverallAttendance();
  check('no data: overall guidance is the getting-started one', o.guidance && o.guidance.pct === null && o.guidance.totalMarked === 0, JSON.stringify(o.guidance));
}

if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log('\nAll attendance guidance checks passed');
