// ==================================================================
// Clarity Desk: WHICH DAYS CAN BE MISSED ("Skip a day?")
// ==================================================================
// Today's line and the calendar share one calculation (skipDayData,
// skipDayWalk, skipDayCost, skipDayMustGo). Locked down here: every class of
// the day counts, labs on their own numbers, breaks and marked classes left
// out, each subject at its own target, the overall % too, and the line falls
// back to its usual words whenever it cannot be sure.
// Tuesday 29 Dec 2026, 10:20, unless a check says otherwise.
// ==================================================================
import { loadApp } from './app-loader.mjs';

let passed = 0, total = 0;
const check = (name, got, want) => {
  total++;
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { passed++; console.log(`✓ [PASS] ${name}`); } else console.error(`✗ [FAIL] ${name}\n    got  ${g}\n    want ${w}`);
};

const NOW = '2026-12-29T10:20:00+05:30';
const kind = (subject, code, type = 'lecture') => (time, end) => ({ subject, code, time, end, type, batches: [], room: 'FF-24' });
const DS = kind('Data Structures', 'DS'), OS = kind('Operating Systems', 'OS'), JAVA = kind('Java Programming', 'JAVA'), OSL = kind('Operating Systems Lab', 'OSL', 'lab');
const counts = (c, present, held) => { const x = c('09:00', '10:00'); return { [x.code]: { subjectName: x.subject, subjectCode: x.code, present, absent: held - present, leave: 0, notEntered: 0 } }; };
const WED = '2026-12-30', THU = '2026-12-31', FRI = '2027-01-01';

function desk({ days, have, marks = {}, now = NOW, extra = {} }) {
  const store = { cos_onboarding_dismissed: 'true', cos_timetable_choice: '"custom"',
    cos_custom_timetable: JSON.stringify({ 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], ...days }),
    cos_attendance_baseline: JSON.stringify(Object.assign({}, ...have)), cos_attendance: JSON.stringify(marks) };
  for (const [k, v] of Object.entries(extra)) store[k] = JSON.stringify(v);
  const app = loadApp(['skipDayData', 'skipDayWalk', 'skipDayCost', 'skipDayMustGo', 'skipDayWords', 'getOverallAttendance'], { now, store });
  const data = app.skipDayData();
  const day = (d) => data.days.find(x => x.dateStr === d);
  const why = (d, off = []) => app.skipDayCost(data, new Set(off), d).map(x => (x.id === 'overall' ? 'Overall' : data.subjects[x.id].name) + (x.why === 'unknown' ? '?' : ''));
  return { app, data, day, why, line: () => app.skipDayWords() || 'usual words', go: (off) => app.skipDayMustGo(data, new Set(off)).map(x => `${x.key.slice(0, 10)} ${x.c.time} ${data.subjects[x.id].name}`) };
}

// ── What a day costs ──
let d = desk({ days: { 3: [DS('10:00', '11:00'), DS('12:00', '13:00'), DS('15:00', '16:00')] }, have: [counts(DS, 16, 20)] });
check('Three classes of a subject that can spare one: not safe', d.why(WED), ['Data Structures', 'Overall']);
check('...and it says which two to go to', d.go([WED]).length, 2);

d = desk({ days: { 3: [DS('10:00', '11:00'), DS('12:00', '13:00')] }, have: [counts(DS, 20, 22)] });
check('Two classes of a subject that can spare four: safe', d.why(WED), []);

d = desk({ days: { 3: [DS('10:00', '11:00'), DS('10:00', '11:00')] }, have: [counts(DS, 16, 20)] });
check('The same class saved twice for one hour counts once', [d.day(WED).classes.length, d.why(WED)], [1, []]);

d = desk({ days: { 3: [OS('10:00', '11:00'), OSL('14:00', '16:00')], 4: [OS('10:00', '11:00')] }, have: [counts(OS, 40, 44), counts(OSL, 5, 9)] });
check('A lab is judged on its own attendance, not the lecture\'s', d.why(WED), ['Operating Systems Lab']);
check('A low subject blocks only the days it meets', d.why(THU), []);

d = desk({ days: { 3: [DS('10:00', '11:00')], 4: [JAVA('10:00', '11:00')] }, have: [counts(DS, 30, 34), counts(JAVA, 10, 30)] });
check('An overall under the target blocks a day whose subjects are fine', d.why(WED), ['Overall']);

d = desk({ days: { 3: [DS('10:00', '11:00')] }, have: [counts(DS, 13, 20)], extra: { cos_att_target: 60 } });
check('The student\'s own target is used', d.data.overall.target === 60 ? d.why(WED) : `target ${d.data.overall.target}`, []);

d = desk({ days: { 3: [DS('10:00', '11:00')] }, have: [counts(DS, 13, 20), counts(OS, 90, 100)], extra: { cos_aims: { v: 1, subjects: { 'Data Structures': 60 } } } });
check('...and a subject\'s own target, when it has one', d.why(WED), []);

d = desk({ days: { 3: [DS('10:00', '11:00')], 4: [OS('10:00', '11:00')] }, have: [counts(DS, 30, 32)] });
check('No attendance saved: the day is not called safe', d.why(THU), ['Operating Systems?']);
check('...and the line keeps its usual words', d.line(), 'usual words');

// ── Days that only fail together ──
const week = { days: { 3: [JAVA('10:00', '11:00')], 4: [JAVA('11:15', '12:15')], 5: [JAVA('09:00', '10:00')] }, have: [counts(JAVA, 18, 23), counts(DS, 60, 62)] };
d = desk(week);
check('Thursday alone and Friday alone are safe', [d.why(THU), d.why(FRI)], [[], []]);
check('Friday is not safe once Thursday is off', d.why(FRI, [THU]), ['Java Programming']);
check('With both off, one class fixes it', d.go([THU, FRI]), [`${THU} 11:15 Java Programming`]);
const w = d.app.skipDayWalk(d.data, new Set(d.data.days.filter(x => [THU, FRI].includes(x.dateStr)).flatMap(x => x.classes.map(c => c.key))));
const java = Object.values(w.subjects).find(s => s.missed.length === 2);
check('The % after both days: Wednesday attended, two missed', [java.attended, java.held, java.under], [19, 26, true]);

// ── What is left out ──
d = desk({ days: { 3: [DS('10:00', '11:00')], 4: [DS('10:00', '11:00')] }, have: [counts(DS, 30, 32)], extra: { cos_holiday: { on: true, since: WED, until: THU } } });
check('A break day has no classes to miss', [d.day(WED).off, d.day(WED).classes.length, d.day(THU).off, d.day(THU).classes.length], [true, 0, false, 1]);

d = desk({ days: { 2: [DS('09:00', '10:00'), OS('10:00', '11:00'), JAVA('11:15', '12:15')] }, have: [counts(DS, 30, 32), counts(OS, 30, 32), counts(JAVA, 30, 32)], marks: { '2026-12-29': { JAVA_1115: 'attended' } } });
check('Today: a class that is over or marked is not counted again', d.day('2026-12-29').classes.map(x => x.c.code), ['OS']);
check('Yesterday is past', [d.day('2026-12-28').past, d.day('2026-12-28').classes.length], [true, 0]);

d = desk({ days: { 3: [DS('10:00', '11:00'), OS('11:00', '12:00')] }, have: [counts(DS, 30, 32)], extra: { cos_hidden_subjects: ['operatingsystems'] } });
check('A subject the student hid is left out', d.day(WED).classes.map(x => x.c.code), ['DS']);

// ── Which weeks ──
d = desk({ days: { 1: [DS('10:00', '11:00')] }, have: [counts(DS, 30, 32)], now: '2027-01-02T10:00:00+05:30' });
check('On a free Saturday the calendar starts on Monday', [d.data.days[0].dateStr, d.data.days.length], ['2027-01-04', 21]);
d = desk({ days: { 6: [DS('10:00', '11:00')] }, have: [counts(DS, 30, 32)], now: '2027-01-02T09:00:00+05:30' });
check('With Saturday classes it stays on this week', d.data.days[0].dateStr, '2026-12-28');

// ── Today's line ──
check('The line names the next safe day', desk(week).line(), 'Wed is safe to miss');
d = desk({ days: { 2: [DS('08:00', '09:00')] }, have: [counts(DS, 30, 32)] });
check('Today is never the day it names', d.line(), 'Tue 5 Jan is safe to miss');
d = desk({ days: { 3: [DS('10:00', '11:00')], 4: [OS('10:00', '11:00')] }, have: [counts(DS, 20, 40), counts(OS, 90, 100)], extra: {} });
check('A far day has its date, a near one does not', d.line(), 'Thu is safe to miss');
d = desk({ days: { 3: [DS('10:00', '11:00')] }, have: [counts(DS, 3, 4), counts(OS, 90, 100)] });
check('No safe day in three weeks', d.line(), 'no safe day yet');
d = desk({ days: { 3: [DS('10:00', '11:00')] }, have: [counts(DS, 10, 40)] });
check('Overall under the target: usual words', d.line(), 'usual words');
d = desk({ days: {}, have: [counts(DS, 30, 32)] });
check('No classes in the timetable: usual words', d.line(), 'usual words');
d = desk(week);
d.app.eval('loadTimetable = () => { throw new Error("broken"); }');
check('Anything going wrong: usual words, Today still draws', d.line(), 'usual words');

// ── It only reads ──
d = desk(week);
const before = JSON.stringify(d.app.store), n = d.app.writes.length;
d.app.skipDayData(); d.line(); d.go([THU, FRI]);
check('Nothing is saved', [JSON.stringify(d.app.store) === before, d.app.writes.length - n], [true, 0]);

console.log(`\nResult: ${passed}/${total} passed`);
if (passed !== total) process.exit(1);
