// ==================================================================
// Clarity Desk: ONE PLACE THAT SAVES ERP FIGURES
// ==================================================================
// planErpFigures / saveErpFigures / clearErpFigures are the only writers of
// cos_attendance_baseline for an ERP scan, typed Portal counts and Clear;
// Checked through that
// interface, and through the real Portal counts save with its form filled.
// ==================================================================
import { loadApp } from './app-loader.mjs';

let failed = 0;
const check = (label, ok, detail = '') => {
  if (ok) console.log(`  ok   ${label}`);
  else { failed++; console.log(`  FAIL ${label}${detail ? `\n       ${detail}` : ''}`); }
};

// Monday: Discrete Mathematics CD101. Clock: Tue 10 Nov 2026.
const CLASSES = [{ subject: 'Discrete Mathematics', code: 'CD101', time: '10:00', end: '11:00', type: 'Lecture' }];
const TT = { 0: [], 1: CLASSES, 2: [], 3: [], 4: [], 5: [], 6: [] };
const rec = (present, absent, extra = {}) => ({
  subjectName: 'Discrete Mathematics', subjectCode: 'CD101', present, absent, leave: 0, notEntered: 0,
  totalSessions: 60, updatedAt: '2026-11-01T04:00:00.000Z', figuresUpTo: '2026-10-31', ...extra
});
const storeFor = ({ baselines = {}, live = {}, tt = TT } = {}) => ({
  cos_attendance: '{}',
  cos_attendance_baseline: JSON.stringify(baselines),
  cos_attendance_live: JSON.stringify(live),
  cos_custom_timetable: JSON.stringify(tt),
  cos_timetable_choice: JSON.stringify('custom'),
  cos_att_v2_state: JSON.stringify({ mode: 'v2', decidedAt: '2026-10-01T00:00:00.000Z' })
});
const NAMES = ['planErpFigures', 'saveErpFigures', 'clearErpFigures', 'getSubjectList', 'getSubjectAttendance',
  'saveSubjectBaselineFromModal', 'generateDeclutterPlan'];
const saved = (app) => JSON.parse(app.store.cos_attendance_baseline || '{}');
const live = (app) => JSON.parse(app.store.cos_attendance_live || '{}');
const row = (present, absent, totalSessions = '') => ({ name: 'Discrete Mathematics', code: 'CD101', present, absent, leave: 0, notEntered: 0, totalSessions });

// ── plan: kinds, filing, planned count ─────────────────────────────
{
  const app = loadApp(NAMES, { store: storeFor({ baselines: { CD101: rec(18, 6) } }) });
  const [newer] = app.planErpFigures([row(20, 6)], '2026-11-09');
  const [older] = app.planErpFigures([row(16, 6)], '2026-11-09');
  const [same] = app.planErpFigures([row('18', '6')], '2026-11-09');
  check('more present is newer, fewer is older, equal counts are same',
    newer.kind === 'newer' && older.kind === 'older' && same.kind === 'same', `${newer.kind} ${older.kind} ${same.kind}`);
  check('filed under the course code', newer.storageKey === 'CD101', newer.storageKey);
  check('a blank Total Sessions keeps the saved planned count', newer.record.totalSessions === 60, String(newer.record.totalSessions));
  check('typed text becomes numbers', same.record.present === 18 && same.record.absent === 6, JSON.stringify(same.record));
}

// ── save: kept rows, taps the figures already count ────────────────
{
  const app = loadApp(NAMES, { store: storeFor({ baselines: { CD101: rec(18, 6) }, live: { CD101: { present: 2, missed: 0, leave: 0 } } }) });
  const older = app.planErpFigures([row(16, 6)], '2026-11-09');
  const r1 = app.saveErpFigures(older);
  check('an older row not picked is kept, nothing written', r1.saved === 0 && r1.kept === 1 && saved(app).CD101.present === 18, JSON.stringify(r1));
  check('nothing saved leaves the taps alone', live(app).CD101 && live(app).CD101.present === 2, JSON.stringify(live(app)));
  const r2 = app.saveErpFigures(older, { useOlder: new Set(['CD101']) });
  check('an older row picked is written', r2.saved === 1 && saved(app).CD101.present === 16 && saved(app).CD101.figuresUpTo === '2026-11-09', JSON.stringify(saved(app).CD101));
  check('saving clears the +1 taps the figures already count', !live(app).CD101, JSON.stringify(live(app)));
}

// ── taps belong to the subject the numbers count them for ──────────
// Data Structures and its lab share CS201; taps on the theory card are
// saved under "CS201" and counted for the theory. Saving the lab's figures
// must not clear them. Two theory subjects sharing CS301: a "CS301" tap
// counts for neither, and saving one of them leaves it alone.
{
  const dsTT = { 0: [], 1: [
    { subject: 'Data Structures', code: 'CS201', time: '10:00', end: '11:00', type: 'Lecture' },
    { subject: 'Data Structures Lab', code: 'CS201', time: '11:00', end: '13:00', type: 'lab' }
  ], 2: [], 3: [], 4: [], 5: [], 6: [] };
  const app = loadApp(NAMES, { store: storeFor({ tt: dsTT, live: { CS201: { present: 2, missed: 0, leave: 0 } } }) });
  const theory = () => app.getSubjectAttendance(app.getSubjectList().find(s => s.name === 'Data Structures'));
  const before = theory().attended;
  const lab = app.planErpFigures([{ name: 'Data Structures Lab', code: 'CS201', present: 7, absent: 3, totalSessions: 20 }], '2026-11-09');
  app.saveErpFigures(lab);
  check('saving the lab\'s figures keeps the theory\'s taps', live(app).CS201 && live(app).CS201.present === 2, JSON.stringify(live(app)));
  check('the theory still counts its 2 taps', before === 2 && theory().attended === 2, `before ${before}, after ${theory().attended}`);
  const th = app.planErpFigures([{ name: 'Data Structures', code: 'CS201', present: 12, absent: 3, totalSessions: 40 }], '2026-11-09');
  app.saveErpFigures(th);
  check('saving the theory\'s figures clears its taps', !live(app).CS201, JSON.stringify(live(app)));

  const twoTT = { 0: [], 1: [
    { subject: 'Operating Systems', code: 'CS301', time: '10:00', end: '11:00', type: 'Lecture' },
    { subject: 'Data Mining', code: 'CS301', time: '11:00', end: '12:00', type: 'Lecture' }
  ], 2: [], 3: [], 4: [], 5: [], 6: [] };
  const app2 = loadApp(NAMES, { store: storeFor({ tt: twoTT, live: { CS301: { present: 1, missed: 0, leave: 0 } } }) });
  app2.saveErpFigures(app2.planErpFigures([{ name: 'Operating Systems', code: 'CS301', present: 9, absent: 1 }], '2026-11-09'));
  check('a tap on a code two subjects share is left alone', live(app2).CS301 && live(app2).CS301.present === 1, JSON.stringify(live(app2)));
}

// ── Undo puts back the figures and the taps ─────────────────────────
{
  const app = loadApp(NAMES, { store: storeFor({ baselines: { CD101: rec(18, 6) }, live: { CD101: { present: 2, missed: 0, leave: 0 } } }) });
  const { saved: n, undo } = app.saveErpFigures(app.planErpFigures([row(22, 6)], '2026-11-09'));
  const mid = saved(app).CD101.present;
  undo();
  check('Undo restores the saved figures and the cleared taps',
    n === 1 && mid === 22 && saved(app).CD101.present === 18 && saved(app).CD101.figuresUpTo === '2026-10-31' && live(app).CD101?.present === 2,
    `${mid} -> ${JSON.stringify(saved(app).CD101)} / ${JSON.stringify(live(app))}`);

  const fresh = loadApp(NAMES, { store: storeFor({}) });
  const r = fresh.saveErpFigures(fresh.planErpFigures([row(5, 1)], '2026-11-09'));
  r.undo();
  check('Undo of a first save leaves no figures behind', !saved(fresh).CD101, JSON.stringify(saved(fresh)));
}

// ── Portal counts: the real form save ──────────────────────────────
// 2 taps of +1 were made, then the student types the portal's 20 of 26
// (which already include them). The subject shows 20 attended, not 22,
// and leaving Total Sessions blank keeps the planned 60.
{
  const app = loadApp(NAMES, { store: storeFor({ baselines: { CD101: rec(18, 6) }, live: { CD101: { present: 2, missed: 0, leave: 0 } } }) });
  const fill = { 'ab-subject-select': 'Discrete Mathematics', 'ab-present': '20', 'ab-absent': '6', 'ab-leave': '', 'ab-not-entered': '', 'ab-total-sessions': '', 'ab-figures-up-to': '2026-11-10' };
  app.eval(`(() => { const f = ${JSON.stringify(fill)}; for (const id in f) document.getElementById(id).value = f[id]; })()`);
  app.saveSubjectBaselineFromModal();
  const b = saved(app).CD101;
  check('Portal counts saved as typed', b && b.present === 20 && b.absent === 6 && b.figuresUpTo === '2026-11-10', JSON.stringify(b));
  check('Portal counts keep the planned Total Sessions when left blank', b && b.totalSessions === 60, JSON.stringify(b));
  check('Portal counts clear the +1 taps they already include', !live(app).CD101, JSON.stringify(live(app)));
  const a = app.getSubjectAttendance(app.getSubjectList().find(s => s.code === 'CD101'));
  check('the subject shows 20 attended, not 22', a.attended === 20, `attended ${a.attended}`);

  // Typed counts lower than saved still save: no "looks older" step.
  app.eval(`document.getElementById('ab-present').value = '15'`);
  app.saveSubjectBaselineFromModal();
  check('lower typed counts still save', saved(app).CD101.present === 15, JSON.stringify(saved(app).CD101));
}

// ── clear ───────────────────────────────────────────────────────────
{
  const app = loadApp(NAMES, { store: storeFor({ baselines: { CD101: rec(18, 6) } }) });
  const subj = app.getSubjectList().find(s => s.code === 'CD101');
  check('clear removes the subject\'s figures', app.clearErpFigures(subj) === true && !saved(app).CD101, JSON.stringify(saved(app)));
  check('clearing again removes nothing', app.clearErpFigures(subj) === false);
}

// ── Tidy: a real duplicate of one subject still merges ─────────────
// (How Tidy treats two subjects that share a code is #5's subject-identity
// work, not this module.)
{
  // A real duplicate of one subject still merges into it.
  const dup = { CD101: rec(10, 2), 'Discrete Maths': rec(3, 1, { subjectCode: '' }) };
  const app = loadApp(NAMES, { store: storeFor({ baselines: dup }) });
  const plan = app.generateDeclutterPlan(TT, dup, []);
  const vals = Object.values(plan.newBaselines);
  check('a real duplicate still merges into one record', vals.length === 1 && vals[0].present === 13, JSON.stringify(plan.newBaselines));
}

if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log('\nAll ERP figures checks passed');
