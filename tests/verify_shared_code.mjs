// ==================================================================
// Clarity Desk: SUBJECTS THAT SHARE A CODE (#620)
// ==================================================================
// A subject is its name; the code is only a hint. Two classes typed without
// a code are both saved with the filler "SUB", and two real courses can
// share a real code. Locked down here:
//  - each subject keeps its own percentage, links, line, +1 taps and figures;
//  - "Clean up desk" merges real duplicates only, never by code alone;
//  - a theory and its lab with one code stay one subject;
//  - one subject on its own reads everything saved the old way as before.
// ==================================================================
process.env.TZ = 'Asia/Kolkata';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { withDeskAssistant } from './lazy-modules.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const appSrc = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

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
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
// A page that accepts anything: messages and redraws run, nothing is shown.
const domStub = () => new Proxy({ style: { setProperty() {}, removeProperty() {} }, dataset: {}, value: '', textContent: '', innerHTML: '', children: [], childNodes: [],
  classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, querySelector: () => null, querySelectorAll: () => [], getAttribute: () => null, closest: () => null,
  getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0, bottom: 0, right: 0 }) },
  { get: (t, k) => (k in t ? t[k] : typeof k === 'string' && /^(append|prepend|insert|remove|replace|set|add|focus|blur|click|scroll|animate|show|close|toggle)/.test(k) ? () => {} : undefined) });
globalThis.document = {
  getElementById: domStub, querySelector: () => null, querySelectorAll: () => [], activeElement: null, hidden: false,
  addEventListener() {}, removeEventListener() {}, createElement: domStub, body: domStub(), documentElement: domStub()
};
const code = appSrc.replace(/import\s+\{[^}]*\}\s+from\s+['"][^'"]*['"];?/g, `
  const STUDENT = { name: 'Test Student', batch: 'A1', roll: '101' };
  const TIMETABLE = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  const EMPTY_TIMETABLE = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  const ASSIGNMENTS = []; const NOTICES = []; const QUICK_LINKS = []; const DEV_UPDATES = [];
`);
const a = new Function(`${withDeskAssistant(code)}\n return { state, getSubjectList, getSubjectAttendance, standingForClass, c2ClassResources, subjectItemForClass, settingsSubjects, getSubjectTarget, setSubjectLine, logSubjectAttendanceAction, undoSubjectAttendanceAction, generateDeclutterPlan, detectDeskPollution, loadTimetable, loadAttendanceBaselines, planErpFigures, subjectNamedIn, ClarityAssistant };`)();

let total = 0, passed = 0; const errors = [];
function check(name, fn) {
  total++;
  try {
    const res = fn();
    if (res === true) { passed++; console.log(`✓ [PASS] ${name}`); }
    else { errors.push(name); console.error(`✗ [FAIL] ${name}: ${typeof res === 'string' ? res : JSON.stringify(res)}`); }
  } catch (err) { errors.push(name); console.error(`✗ [ERROR] ${name}: ${err.stack}`); }
}
const same = (got, want) => JSON.stringify(got) === JSON.stringify(want) ? true : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`;

const cls = (subject, code, time, type = 'lecture') => ({ subject, code, time, end: '', type, batches: [] });
const week = (days) => ({ 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], ...days });
const J = JSON.stringify;
const read = (k) => JSON.parse(store[k] || '{}');
function seed(tt, extra = {}) {
  localStorage.clear();
  a.state.customTasks = [];
  store.cos_custom_timetable = J(tt);
  store.cos_timetable_choice = J('custom');
  store.cos_att_v2_state = J({ mode: 'v2', decidedAt: '2026-10-01T00:00:00Z' });
  for (const [k, v] of Object.entries(extra)) store[k] = J(v);
}
const figures = (name, code, present, absent) => ({ subjectName: name, subjectCode: code, present, absent, leave: 0, notEntered: 0 });
const card = (name) => a.getSubjectList().find(s => s.name === name);
const present = (name) => a.getSubjectAttendance(card(name)).present;
const plan = () => a.generateDeclutterPlan(a.loadTimetable(), a.loadAttendanceBaselines(), a.state.customTasks, 'all');
const subjectsOf = (tt) => Object.values(tt).flat().map(c => c.subject);

// Two subjects, with figures (90% and 50%), a link and a task each.
function desk([A, B, ca, cb]) {
  seed(week({ 1: [cls(A, ca, '09:00'), cls(B, cb, '10:00')] }), {
    cos_attendance_baseline: { [ca]: figures(A, ca, 9, 1), [ca === cb ? B : cb]: figures(B, cb, 5, 5) },
    cos_custom_links: [
      { subject: A, code: ca, resources: [{ url: 'https://a.example/a', label: 'First notes' }] },
      { subject: B, code: cb, resources: [{ url: 'https://a.example/b', label: 'Second notes' }] }]
  });
  a.state.customTasks = [{ id: 't1', title: 'File', subject: B, code: cb, status: 'pending' }];
}

for (const [label, d] of [
  ['no code typed', ['Maths', 'Physics', 'SUB', 'SUB']],
  ['one real code', ['Operating Systems', 'Data Mining', 'CS301', 'CS301']],
  ['separate codes', ['Operating Systems', 'Data Mining', 'CS301', 'CS302']]
]) {
  const [A, B, ca, cb] = d;
  const second = () => a.loadTimetable()[1][1];
  check(`${label}: a class shows its own percentage`, () => { desk(d); const s = a.standingForClass(second()); return s.startsWith('50%') ? true : s; });
  check(`${label}: a class lists its own links`, () => { desk(d); return same(a.c2ClassResources(second()).map(x => x.r.label), ['Second notes']); });
  check(`${label}: Settings lists both subjects`, () => { desk(d); return same(a.settingsSubjects().map(s => s.name), [A, B]); });
  check(`${label}: a line set on one subject leaves the other alone`, () => {
    desk(d);
    store.cos_aims = J({ line: 75, kind: 'line', subjects: a.setSubjectLine({}, card(B), 90) });
    return same([a.getSubjectTarget(card(A)), a.getSubjectTarget(card(B))], [75, 90]);
  });
  check(`${label}: a line saved under the code and the name (before this fix) reads for its own subject only`, () => {
    desk(d);
    store.cos_aims = J({ line: 75, kind: 'line', subjects: { [cb]: 90, [B]: 90 } });
    return same([a.getSubjectTarget(card(A)), a.getSubjectTarget(card(B))], [75, 90]);
  });
  for (const key of [B, ...(ca === cb ? [] : [cb])]) {
    check(`${label}: Present +1 on ${B} (as "${key}") counts there, and Undo taps takes it back`, () => {
      desk(d);
      a.logSubjectAttendanceAction(key, 'present');
      const after = [present(A), present(B), a.getSubjectAttendance(card(B)).liveAdj.present, a.getSubjectAttendance(card(A)).liveAdj.present];
      a.undoSubjectAttendanceAction(key);
      return same([after, [present(A), present(B)]], [[9, 6, 1, 0], [9, 5]]);
    });
  }
  check(`${label}: no "Duplicate subject cards" banner`, () => { desk(d); return same(a.detectDeskPollution(), false); });
  check(`${label}: clean-up keeps both subjects, their classes, figures, links and tasks`, () => {
    desk(d);
    const p = plan();
    const got = {
      classes: p.newTimetable[1].map(c => `${c.subject} ${c.code}`),
      figures: Object.entries(p.newBaselines).map(([k, v]) => `${k}: ${v.subjectName} ${v.present}/${v.absent}`),
      links: p.newLinks.map(l => l.subject), tasks: p.newTasks.map(t => t.subject), removed: p.orphanSubjects.map(o => o.name)
    };
    return same(got, {
      classes: [`${A} ${ca}`, `${B} ${cb}`],
      figures: [`${ca}: ${A} 9/1`, `${ca === cb ? B : cb}: ${B} 5/5`],
      links: [A, B], tasks: [B], removed: []
    });
  });
  check(`${label}: clean-up keeps each subject's own line`, () => {
    desk(d);
    store.cos_aims = J({ line: 75, kind: 'line', subjects: { [cb]: 90, [B]: 90 } });
    const p = plan();
    store.cos_aims = J({ line: 75, kind: 'line', subjects: p.newAimSubjects });
    return same([a.getSubjectTarget(card(A)), a.getSubjectTarget(card(B))], [75, 90]);
  });
  check(`${label}: clean-up leaves every mark on its own class`, () => {
    desk(d);
    const day = { [`${ca}_0900`]: 'attended', [`${cb}_1000`]: 'skipped', [`${B.replace(/ /g, '')}_1500x`]: 'attended' };
    const names = { [`${ca}_0900`]: { name: A, code: ca, type: 'lecture' }, [`${cb}_1000`]: { name: B, code: cb, type: 'lecture' } };
    store.cos_attendance = J({ '2026-10-05': day });
    store.cos_mark_subjects = J({ '2026-10-05': names });
    const before = [present(A), present(B)];
    const p = plan();
    store.cos_attendance = J(p.newDailyAttendance);
    store.cos_mark_subjects = J(p.newMarkSubjects);
    return same([[present(A), present(B)], p.newMarkSubjects['2026-10-05'], p.unmatchedDailyLogs.length], [before, names, 0]);
  });
}

// ── One subject on its own: everything saved the old way reads the same ──
const ALONE = () => seed(week({ 1: [cls('Physics', 'SUB', '10:00')] }), {
  cos_attendance_baseline: { SUB: figures('Physics', 'SUB', 5, 5) },
  cos_attendance_live: { SUB: { present: 2, missed: 0, leave: 0 } },
  cos_aims: { line: 75, kind: 'line', subjects: { SUB: 80 } }
});
check('one SUB subject: old figures, taps and line still count', () => { ALONE(); return same([present('Physics'), a.getSubjectTarget(card('Physics'))], [7, 80]); });
check('one SUB subject: a new tap joins the old ones, and Undo taps clears them', () => {
  ALONE();
  a.logSubjectAttendanceAction('Physics', 'present');
  const after = present('Physics');
  a.undoSubjectAttendanceAction('Physics');
  return same([after, present('Physics')], [8, 5]);
});
check('one SUB subject: a tap made before a second SUB subject arrives stays its own', () => {
  seed(week({ 1: [cls('Physics', 'SUB', '10:00')] }));
  a.logSubjectAttendanceAction('Physics', 'present');
  store.cos_custom_timetable = J(week({ 1: [cls('Maths', 'SUB', '09:00'), cls('Physics', 'SUB', '10:00')] }));
  return same([present('Maths'), present('Physics')], [0, 1]);
});
check('a lab-only subject with no code: +1 counts for the lab, alone or beside another subject', () => {
  const out = [];
  for (const more of [[], [cls('Maths', 'SUB', '09:00')]]) {
    seed(week({ 1: [cls('Chemistry Lab', 'SUB', '10:00', 'lab'), ...more] }));
    const name = a.getSubjectList()[0].name;
    a.logSubjectAttendanceAction(name, 'missed');
    out.push(a.getSubjectList().map(s => `${s.name} ${a.getSubjectAttendance(s).skipped} ${a.getSubjectAttendance(s).liveAdj.missed}`));
  }
  return same(out, [['Chemistry 1 1'], ['Chemistry 1 1', 'Maths 0 0']]);
});
check('a lab-only card with saved theory figures: +1 counts in the figure the card shows', () => {
  seed(week({ 1: [cls('Geology Lab', 'SUB', '10:00', 'lab')] }), { cos_attendance_baseline: { SUB: figures('Geology', 'SUB', 5, 5) } });
  const before = present('Geology');
  a.logSubjectAttendanceAction('Geology', 'present');
  return same([before, present('Geology'), a.getSubjectAttendance(card('Geology')).liveAdj.present], [5, 6, 1]);
});
check('a hidden subject\'s class does not borrow another subject\'s percentage', () => {
  desk(['Maths', 'Physics', 'SUB', 'SUB']);
  store.cos_hidden_subjects = J(['physics']);
  if (a.getSubjectList().length !== 1) return `setup: ${a.getSubjectList().map(s => s.name)}`;
  return same(a.standingForClass(a.loadTimetable()[1][1]), '');
});
check('the same name typed in different capitals is one subject', () => {
  seed(week({ 1: [cls('Physics', 'SUB', '09:00'), cls('physics', 'SUB', '10:00'), cls('Maths', 'SUB', '11:00')] }));
  return same(a.subjectItemForClass(a.loadTimetable()[1][1])?.name, 'Physics');
});
check('a subject whose first class is a lab still counts as sharing its code', () => {
  seed(week({ 1: [cls('Operating Systems', 'CS301', '09:00', 'lab'), cls('Data Mining', 'CS301', '10:00'), cls('Operating Systems', 'CS301', '11:00')] }));
  const keys = a.planErpFigures([{ name: 'Operating Systems', code: 'CS301', present: 5 }, { name: 'Data Mining', code: 'CS301', present: 6 }], '2026-10-01').map(r => r.storageKey);
  return new Set(keys).size === 2 ? true : keys;
});

// ── Clean up desk: what still merges, and what never does ──
check('a theory and its lab with one code stay one subject', () => {
  seed(week({ 1: [cls('Chemistry', 'CH101', '09:00'), cls('Chemistry Lab', 'CH101', '10:00', 'lab')] }), { cos_attendance_baseline: { CH101: figures('Chemistry', 'CH101', 9, 1) } });
  const p = plan();
  return same([a.getSubjectList().map(s => s.name), p.orphanSubjects.length, Object.values(p.newBaselines).map(b => `${b.subjectName} ${b.present}`), a.getSubjectTarget(card('Chemistry'))], [['Chemistry'], 0, ['Chemistry 9'], 75]);
});
const merged = (names, code = 'SUB') => { seed(week({ 1: names.map((n, i) => cls(n, code, `${9 + i}:00`.padStart(5, '0'))) })); return new Set(subjectsOf(plan().newTimetable)).size; };
check('Maths II and Maths III stay apart', () => same([merged(['Maths II', 'Maths III']), merged(['Mathematics II', 'Mathematics III']), merged(['Applied Mathematics II', 'Applied Mathematics III'], 'MA201')], [2, 2, 2]));
check('Math VII is not a short form of Maths VIII', () => same(merged(['Math VII', 'Maths VIII']), 2));
check('Physics 1 and Physics 2 with one code stay apart', () => same(merged(['Physics 1', 'Physics 2']), 2));
check('short names one letter apart stay apart (AIML / AIDL)', () => same(merged(['AIML', 'AIDL']), 2));
check('a typo with the same number still merges', () => same([merged(['Open Elective 1', 'Open Electiv 1']), merged(['Applied Maths II', 'Applied Math II'])], [1, 1]));
check('a spelling duplicate and a short form still merge', () => same([merged(['Data Structure', 'Data Structures']), merged(['Prob & Stats', 'Probability and Statistics'])], [1, 1]));
check('names that carry the shared code themselves stay apart', () => {
  seed(week({ 1: [cls('Operating Systems CS301', 'CS301', '09:00'), cls('Data Mining CS301', 'CS301', '10:00')] }));
  return same(plan().newTimetable[1].map(c => c.subject), ['Operating Systems', 'Data Mining']);
});
check('MA and MAT201: a MAT201 mark stays MAT201', () => {
  seed(week({ 1: [cls('Maths', 'MA', '09:00'), cls('Materials', 'MAT201', '10:00')] }), { cos_attendance: { '2026-10-05': { MAT201_1000: 'attended', MA_0900: 'attended' } } });
  return same(Object.keys(plan().newDailyAttendance['2026-10-05']).sort(), ['MAT201_1000', 'MA_0900']);
});
check('figures under a shared code that name no subject are kept as they are', () => {
  desk(['Operating Systems', 'Data Mining', 'CS301', 'CS301']);
  const old = { present: 4, absent: 1, leave: 0, notEntered: 0 };
  store.cos_attendance_baseline = J({ CS301: old });
  const p = plan();
  return same([p.newBaselines, p.orphanSubjects.length], [{ CS301: old }, 0]);
});

// ── Ask Desk ──
check('Ask Desk: "sub" is a word, never a subject', () => {
  desk(['Maths', 'Physics', 'SUB', 'SUB']);
  const u = a.ClarityAssistant.understand('which sub has low attendance');
  return u.subject ? u.subject.name : true;
});
check('Ask Desk: a code two subjects share does not pick the first one', () => {
  desk(['Operating Systems', 'Data Mining', 'CS301', 'CS301']);
  const u = a.ClarityAssistant.understand('attendance in cs301'), n = a.ClarityAssistant.understand('attendance in data mining');
  return same([u.subject ? u.subject.name : null, n.subject?.name], [null, 'Data Mining']);
});

// ── Leftover names ──
// A task or Vault section still under a subject's old name has its code too. It is no second subject:
// not in the timetable, no counts. The real subject keeps its code, as the attendance numbers have it.
const DBMS = 'Database Management Systems', OLD = 'DB Systems';
for (const [what, left, tasks = []] of [
  ['a Vault section', { cos_custom_links: [{ subject: OLD, code: 'dbms', resources: [{ url: 'https://example.com/o', label: 'Old notes' }] }] }],
  ['a task', {}, [{ id: 'o', title: 'Old file', subject: OLD, code: 'DBMS', status: 'pending' }]],
]) check(`${what} under an old name does not take the code from the subject`, () => {
  seed(week({ 1: [cls(DBMS, 'DBMS', '09:00')] }), { cos_attendance_live: { DBMS: { present: 3, missed: 1, leave: 0 } }, cos_aims: { v: 1, line: 75, kind: 'line', subjects: { DBMS: 85 } }, ...left });
  a.state.customTasks = tasks;
  if (!card(OLD)) return 'the leftover is not in the list, so this proves nothing';
  const links = a.c2ClassResources(a.loadTimetable()[1][0]).length;
  const rows = a.settingsSubjects().map(s => s.name), oldLine = a.getSubjectTarget(card(OLD));
  a.logSubjectAttendanceAction(DBMS, 'present');
  return same([present(DBMS), a.getSubjectTarget(card(DBMS)), links, read('cos_attendance_live'), rows, oldLine], [4, 85, left.cos_custom_links ? 1 : 0, { DBMS: { present: 4, missed: 1, leave: 0 } }, [DBMS], 85]);
});
check('a subject only on a task, with no code, does not read the line of the one class with no code', () => {
  seed(week({ 1: [cls('Maths', 'SUB', '09:00')] }), { cos_aims: { v: 1, line: 75, kind: 'line', subjects: { SUB: 90 } } });
  a.state.customTasks = [{ id: 'o', title: 'Lens file', subject: 'Physics', code: 'SUB', status: 'pending' }];
  return same([a.getSubjectTarget(card('Maths')), a.getSubjectTarget(card('Physics')), a.settingsSubjects().map(s => s.name)], [90, 75, ['Maths', 'Physics']]);
});
check('saved counts under another name do share the code: a tap goes under the name, where it counts', () => {
  seed(week({ 1: [cls(DBMS, 'DBMS', '09:00')] }), { cos_attendance_baseline: { [OLD]: figures(OLD, 'DBMS', 5, 5) } });
  a.logSubjectAttendanceAction(DBMS, 'present');
  return same([present(DBMS), present(OLD)], [1, 5]);
});

// ── Typing a task ──
const typed = (line) => a.subjectNamedIn(line, a.getSubjectList())?.name || null;
check('typing a task: a code only one subject has still finds it, as a word of its own', () => {
  desk(['Operating Systems', 'Data Mining', 'CS301', 'CS302']);
  return same([typed('CS302 file'), typed('cs301: read ch 4'), typed('xcs302x'), typed('buy milk')], ['Data Mining', 'Operating Systems', null, null]);
});
check('typing a task: a shared code or "sub" picks nobody, a name does, the longest first', () => {
  desk(['Operating Systems', 'Data Mining', 'CS301', 'CS301']);
  const shared = [typed('CS301 file'), typed('CS301 data mining file')];
  desk(['Maths', 'Physics', 'SUB', 'SUB']);
  const filler = [typed('Submit file'), typed('sub file'), typed('Submit Physics file')];
  seed(week({ 1: [cls('Physics', 'SUB', '09:00'), cls('Applied Physics', 'SUB', '10:00')] }));
  return same([shared, filler, typed('applied physics file')], [[null, 'Data Mining'], [null, null, 'Physics'], 'Applied Physics']);
});

console.log('\n========================================');
console.log(`TOTAL SCENARIOS CHECKED: ${total}`);
console.log(`PASSED: ${passed}`);
console.log(`FAILED: ${total - passed}`);
console.log('========================================');
if (errors.length) { console.error('❌ SHARED CODE TESTS FAILED'); process.exit(1); }
console.log('🏆 ALL SHARED CODE TESTS PASSED! 🚀');
process.exit(0);
