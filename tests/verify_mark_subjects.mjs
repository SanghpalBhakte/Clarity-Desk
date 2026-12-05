// Marks remember their subject (#542): a mark with a stored subject counts
// for that subject only, in both attendance maths; marks without one count
// as before; another device's entries are merged, never dropped.
import { loadApp } from './app-loader.mjs';

const T = JSON.stringify;
const D1 = '2026-11-04', D2 = '2026-11-09';   // Wednesday, Monday
// Optics QA101 (Wed 10:00) was replaced by Economics QA101 in the same slot.
const store = {
  cos_custom_timetable: T({ 0: [], 1: [], 2: [], 3: [{ time: '10:00', end: '11:00', subject: 'Economics', code: 'QA101', type: 'lecture', cid: 'econ01' }], 4: [], 5: [], 6: [] }),
  cos_attendance: T({ [D1]: { QA101_1000iopt001: 'attended', QA101_1000iopt002: 'skipped' }, [D2]: { QA101_1000: 'attended' } }),
  cos_mark_subjects: T({ [D1]: { QA101_1000iopt001: { name: 'Optics', code: 'QA101', type: 'lecture' }, QA101_1000iopt002: { name: 'Optics', code: 'QA101', type: 'lecture' } } })
};
const names = ['getSubjectList', 'getSubjectAttendanceV1', 'getSubjectAttendanceV2', 'mergeMarkSubjects', 'markSubjectFor'];
const app = loadApp(names, { store });

let failed = 0;
const check = (name, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) failed++; };
const subj = (n) => app.getSubjectList().find((s) => s.name === n);

const optics = subj('Optics'), econ = subj('Economics');
check('a replaced subject with stored marks stays in the subject list', !!optics && !!econ);
const v1o = app.getSubjectAttendanceV1(optics), v1e = app.getSubjectAttendanceV1(econ);
const v2o = app.getSubjectAttendanceV2(optics), v2e = app.getSubjectAttendanceV2(econ);
check('older maths: Optics keeps its two stored marks', v1o.present === 1 && v1o.absent === 1);
check('newer maths: Optics keeps its two stored marks', v2o.present === 1 && v2o.absent === 1);
// The old-format QA101_1000 mark has no stored subject: counted as before
// (the older maths by code, the newer through today's timetable slot).
check('older maths: Economics gets only the old-format mark, as before', v1e.present === 1 && v1e.absent === 0);
check('newer maths: Economics gets only the old-format mark, as before', v2e.present === 1 && v2e.absent === 0);

const mine = { [D1]: { a: { name: 'Optics' } } };
const theirs = { [D1]: { a: { name: 'Physics' }, b: { name: 'Chemistry' } }, [D2]: { c: { name: 'Biology' } } };
const merged = app.mergeMarkSubjects(mine, theirs);
check('merging keeps another device\'s entries', merged[D1].b.name === 'Chemistry' && merged[D2].c.name === 'Biology');
check('merging keeps this device\'s entry on a clash', merged[D1].a.name === 'Optics');
check('a bad cloud value changes nothing', JSON.stringify(app.mergeMarkSubjects(mine, null)) === JSON.stringify(mine));
check('an entry with no name is ignored', app.markSubjectFor(D1, 'x', { [D1]: { x: { code: 'QA' } } }) === null);

if (failed) { console.log(`\n${failed} mark subject check(s) failed.`); process.exit(1); }
console.log('\nAll mark subject checks passed.');
