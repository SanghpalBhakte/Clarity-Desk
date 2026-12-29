// ==================================================================
// Clarity Desk: "Duplicate subject cards found" banner (detectDeskPollution)
// ==================================================================
// Locked down here: the Subject Hubs banner (and the red dot on Manage)
// shows only when "Clean up desk" would actually change the timetable.
//  - the A2 sample template (Load Sample Template > Batch A2 > Confirm &
//    Save) never triggers it ("Multi Disciplinary Minor" used to match the
//    junk token "no" inside "Minor");
//  - a real duplicate ("Data Structure" + "Data Structures" as separate
//    lectures) still triggers it, and stops once the cleanup is applied;
//  - numbered subjects ("Open Elective 1" / "Open Elective 2") are never
//    merged by the cleanup, so they never trigger it either;
//  - another batch's lab and garbled scan text trigger it; a garbled free
//    slot (off row) and an empty timetable do not.
// ==================================================================
process.env.TZ = 'Asia/Kolkata';
import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const appSrc = fs.readFileSync(`${ROOT}/app.js`, 'utf8');
// The real sample template, so this follows data.js if the sample changes.
const dataSrc = fs.readFileSync(`${ROOT}/data.js`, 'utf8').replace(/^export\s+/gm, '');

const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
  clear: () => { for (const k of Object.keys(store)) delete store[k]; }
};
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
globalThis.window = globalThis;
const domStub = (id) => ({ id, style: {}, classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, remove() {}, focus() {}, value: '', textContent: '', innerHTML: '', querySelector: () => null, querySelectorAll: () => [], setAttribute() {}, getAttribute: () => null });
globalThis.document = {
  getElementById: domStub,
  querySelector: () => null,
  querySelectorAll: () => [],
  activeElement: null, hidden: false,
  addEventListener() {}, removeEventListener() {},
  createElement: (tag) => ({ tagName: tag, style: {}, classList: { add() {}, remove() {} }, appendChild() {}, remove() {}, addEventListener() {}, removeEventListener() {}, setAttribute() {} }),
  body: { appendChild() {} }, documentElement: { setAttribute() {}, getAttribute: () => null, style: {} }
};

const code = appSrc.replace(/import\s+\{[^}]*\}\s+from\s+['"][^'"]*['"];?/g, dataSrc);
const a = new Function(`${code}\n return { state, buildFilteredAidsTimetable, saveTimetable, syncSubjectsAfterTimetableSave, getSubjectList, detectDeskPollution, generateDeclutterPlan, loadTimetable, loadAttendanceBaselines, safeSetStorage, KEY_PROFILE, setProfile: (p) => { liveProfile = p; } };`)();

function seed(tt, batch = '') {
  localStorage.clear();
  a.state.customTasks = [];
  a.setProfile({ name: 'Test Student', batch });
  a.safeSetStorage(a.KEY_PROFILE, { name: 'Test Student', batch });
  a.saveTimetable(tt);
  a.syncSubjectsAfterTimetableSave(tt);
}
const lecture = (subject, time = '10:00') => ({ subject, code: '', time, end: '11:00', type: 'lecture', batches: [] });
const week = (days) => ({ 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], ...days });

let total = 0, passed = 0; const errors = [];
function check(name, fn) {
  total++;
  try {
    const res = fn();
    if (res === true) { passed++; console.log(`✓ [PASS] ${name}`); }
    else { errors.push({ name, error: res }); console.error(`✗ [FAIL] ${name}: ${res}`); }
  } catch (err) { errors.push({ name, error: err.message }); console.error(`✗ [ERROR] ${name}: ${err.stack}`); }
}

check('1. A2 sample template saved for Batch A2 shows no duplicate banner', () => {
  seed(a.buildFilteredAidsTimetable('A2'), 'A2');
  const names = a.getSubjectList().map(s => s.name);
  if (!names.includes('Multi Disciplinary Minor')) return `sample changed? subjects: ${names.join(', ')}`;
  const plan = a.generateDeclutterPlan(a.loadTimetable(), a.loadAttendanceBaselines(), [], 'A2');
  if (plan.archivedSlots.length) return `cleanup would remove ${plan.archivedSlots.length} slot(s)`;
  return a.detectDeskPollution() === false ? true : 'banner shown although cleanup changes nothing';
});

check('2. Same A2 timetable with no batch on the profile shows no banner', () => {
  seed(a.buildFilteredAidsTimetable('A2'), '');
  return a.detectDeskPollution() === false ? true : 'banner shown';
});

check('3. "Data Structure" + "Data Structures" as separate lectures shows the banner', () => {
  seed(week({ 1: [lecture('Data Structure')], 2: [lecture('Data Structures')] }));
  return a.detectDeskPollution() === true ? true : 'real duplicate not flagged';
});

check('4. Banner goes away once that cleanup is applied', () => {
  seed(week({ 1: [lecture('Data Structure')], 2: [lecture('Data Structures')] }));
  const plan = a.generateDeclutterPlan(a.loadTimetable(), {}, [], 'all');
  a.saveTimetable(plan.newTimetable);
  const subjects = a.loadTimetable()[1].concat(a.loadTimetable()[2]).map(c => c.subject);
  if (new Set(subjects).size !== 1) return `not merged: ${subjects.join(', ')}`;
  return a.detectDeskPollution() === false ? true : 'banner still shown after cleanup';
});

check('5. Another batch\'s lab shows the banner (cleanup would remove it)', () => {
  seed(week({ 1: [lecture('Data Structures'), { subject: 'Web Development', code: 'WD', time: '13:30', end: '15:30', type: 'lab', batches: ['B1'] }] }), 'A1');
  return a.detectDeskPollution() === true ? true : 'other-batch lab not flagged';
});

check('6. Garbled scan text in a class shows the banner; the same text on a free slot does not', () => {
  seed(week({ 1: [lecture('Data Structures'), lecture('ADzeame', '11:00')] }));
  if (a.detectDeskPollution() !== true) return 'garbled class not flagged';
  seed(week({ 1: [lecture('Data Structures'), { subject: 'ADzeame', time: '11:00', end: '12:00', type: 'off', batches: [] }] }));
  return a.detectDeskPollution() === false ? true : 'garbled free slot flagged';
});

check('7. Empty timetable shows no banner', () => {
  seed(week({}));
  return a.detectDeskPollution() === false ? true : 'banner on empty desk';
});

// Numbered subjects ("Open Elective 1" / "Open Elective 2") are different
// subjects: cleanup must never merge them, whatever else is saved.
const OE_TT = () => week({ 1: [lecture('Open Elective 1')], 2: [lecture('Open Elective 2')], 3: [lecture('Physics 1')], 4: [lecture('Physics 2')] });
const planSubjects = () => {
  const plan = a.generateDeclutterPlan(a.loadTimetable(), a.loadAttendanceBaselines(), [], 'all');
  return Object.values(plan.newTimetable).flat().map(c => c.subject).sort().join(', ');
};
const EXPECTED_OE = 'Open Elective 1, Open Elective 2, Physics 1, Physics 2';

check('8. Open Elective 1/2 and Physics 1/2 stay separate with no saved subjects', () => {
  seed(OE_TT());
  localStorage.removeItem('cos_custom_links');
  const got = planSubjects();
  if (got !== EXPECTED_OE) return `cleanup would merge: ${got}`;
  return a.detectDeskPollution() === false ? true : 'banner shown for numbered subjects';
});

check('9. ...and stay separate when only "Open Elective 1" has attendance saved', () => {
  seed(OE_TT());
  localStorage.removeItem('cos_custom_links');
  a.safeSetStorage('cos_attendance_baseline', { 'OE-1': { subjectCode: 'OE-1', subjectName: 'Open Elective 1', present: 10, absent: 2, leave: 0, notEntered: 0, totalSessions: 0 } });
  const got = planSubjects();
  if (got !== EXPECTED_OE) return `cleanup would merge: ${got}`;
  return a.detectDeskPollution() === false ? true : 'banner shown for numbered subjects';
});

check('10. A typo with the same number still merges ("Open Electiv 1" -> "Open Elective 1")', () => {
  seed(week({ 1: [lecture('Open Elective 1')], 2: [lecture('Open Electiv 1')] }));
  const got = planSubjects();
  if (got !== 'Open Elective 1, Open Elective 1') return `not merged: ${got}`;
  return a.detectDeskPollution() === true ? true : 'real numbered duplicate not flagged';
});

// A subject that is saved once is not a duplicate, even when the cleanup
// would tidy its name ("Chemistry Lab" -> "Chemistry", marked as a lab).
check('11. One "Chemistry Lab" class saved as a lecture shows no banner', () => {
  seed(week({ 1: [lecture('Maths'), lecture('Chemistry Lab', '11:00')] }));
  return a.detectDeskPollution() === false ? true : 'single subject flagged as a duplicate';
});

check('12. One "... Laboratory" lab shows no banner', () => {
  seed(week({ 1: [lecture('Maths'), { subject: 'Database Management Systems Laboratory', code: 'DBMSL', time: '11:00', end: '13:00', type: 'lab', batches: [] }] }));
  return a.detectDeskPollution() === false ? true : 'single lab flagged as a duplicate';
});

check('13. A class spelled differently from a subject with saved attendance still shows the banner', () => {
  seed(week({ 1: [lecture('Maths'), lecture('Data Structure', '11:00')] }));
  localStorage.setItem('cos_attendance_baseline', JSON.stringify({ DS: { subjectName: 'Data Structures', subjectCode: 'DS', present: 5, absent: 1, leave: 0, notEntered: 0 } }));
  return a.detectDeskPollution() === true ? true : 'split subject not flagged';
});

// The banner and the cleanup must agree: a break or free slot is never
// flagged, so the cleanup must never remove it either (it used to: the
// banner skipped it, but "Declutter my desk" deleted it as garbled text).
const fullPlan = (batch = 'all') => a.generateDeclutterPlan(a.loadTimetable(), a.loadAttendanceBaselines(), [], batch);
const offSlot = (subject, time, batches = []) => ({ subject, code: '', time, end: '12:00', type: 'off', batches });

check('14. A free slot with garbled text is kept by the cleanup (and shows no banner)', () => {
  seed(week({ 1: [lecture('Data Structures'), offSlot('ADzeame', '11:00')] }));
  const plan = fullPlan();
  if (plan.archivedSlots.length) return `cleanup would remove: ${plan.archivedSlots.map(s => s.subject).join(', ')}`;
  if (!plan.newTimetable[1].some(c => c.subject === 'ADzeame' && c.type === 'off')) return 'free slot missing from the cleaned timetable';
  return a.detectDeskPollution() === false ? true : 'banner shown for a free slot';
});

check('15. Another group\'s "Library" break is kept; that group\'s lab is still removed', () => {
  seed(week({ 1: [lecture('Data Structures'), offSlot('Library', '11:00', ['B1']), { subject: 'Web Development', code: 'WD', time: '13:30', end: '15:30', type: 'lab', batches: ['B1'] }] }), 'A1');
  const plan = fullPlan('A1');
  const gone = plan.archivedSlots.map(s => s.subject);
  if (gone.join() !== 'Web Development') return `removed: ${gone.join(', ') || 'nothing'}`;
  return plan.newTimetable[1].some(c => c.subject === 'Library') ? true : 'Library break was removed';
});

check('16. Garbled text on a real class is still removed by the cleanup', () => {
  seed(week({ 1: [lecture('Data Structures'), lecture('ADzeame', '11:00')] }));
  const plan = fullPlan();
  return plan.archivedSlots.some(s => s.subject === 'ADzeame' && s.reason === 'garbled-ocr') ? true : 'garbled class kept';
});

// #620: a shared code never makes two names one subject. Classes typed
// without a code all share the filler "SUB".
check('18. Two subjects with one code show no banner and are not merged', () => {
  for (const [code, names] of [['SUB', ['Maths', 'Physics']], ['CS301', ['Operating Systems', 'Data Mining']]]) {
    seed(week({ 1: names.map((n, i) => ({ ...lecture(n, `1${i}:00`), code })) }));
    if (planSubjects() !== [...names].sort().join(', ')) return `cleanup would merge: ${planSubjects()}`;
    if (a.detectDeskPollution() !== false) return `banner shown for ${names.join(' and ')}`;
  }
  return true;
});

check('17. Subject Hubs shows one clean-up prompt: the banner, no extra dot on Manage', () => {
  const summary = appSrc.match(/<summary aria-label="Edit subjects">[^\n]*<\/summary>/);
  if (!summary) return 'Edit subjects button not found';
  if (summary[0].includes('sj-dot')) return 'dot still shown next to the banner';
  return /\$\{hasPollution \? `\s*<button type="button" class="sj-notice"/.test(appSrc) ? true : 'banner missing';
});

console.log('\n========================================');
console.log(`TOTAL SCENARIOS CHECKED: ${total}`);
console.log(`PASSED: ${passed}`);
console.log(`FAILED: ${total - passed}`);
console.log('========================================');
if (errors.length) { console.error('❌ DESK POLLUTION TESTS FAILED'); process.exit(1); }
console.log('🏆 ALL DESK POLLUTION TESTS PASSED! 🚀');
process.exit(0);
