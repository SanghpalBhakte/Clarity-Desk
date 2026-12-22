// Clarity Desk: a 2-hour lab a timetable scan read as two 1-hour halves is
// one class again (mergeAdjacentDuplicatePeriods in timetable-ocr.js).
// Halves of a lab still join when a detail is missing from one of them; two
// details that differ, or a lecture with a missing detail, are never joined.
import fs from 'fs';
const src = fs.readFileSync(new URL('../timetable-ocr.js', import.meta.url), 'utf8').replace(/^export function /m, 'function ');
const createTimetableOcr = new Function(`${src}\nreturn createTimetableOcr;`)();

const timeToMinutes = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
const { mergeAdjacentDuplicatePeriods: join } = createTimetableOcr({ timeToMinutes });

let fails = 0;
const check = (name, ok, got) => { if (!ok) { fails++; console.error('FAIL', name, got === undefined ? '' : JSON.stringify(got)); } else console.log('ok  ', name); };
const row = (time, end, over = {}) => ({ day: 'Tue', time, end, subject: 'APP Lab', teacher: 'Prof. Rao', room: 'L-2', type: 'lab', batches: [], ...over });
const times = (rows) => rows.map(r => `${r.subject} ${r.time}-${r.end}`).join(' | ');

let r = join([row('10:00', '11:00'), row('11:00', '12:00')]);
check('two matching halves are one lab', times(r) === 'APP Lab 10:00-12:00' && !r[0].isUncertain, r);
r = join([row('10:00', '11:00'), row('11:00', '12:00', { room: '' })]);
check('room missing from the second half: one lab, marked to check', times(r) === 'APP Lab 10:00-12:00' && r[0].room === 'L-2' && r[0].isUncertain === true, r);
r = join([row('10:00', '11:00', { teacher: '', room: '' }), row('11:00', '12:00')]);
check('details missing from the first half are filled from the second', times(r) === 'APP Lab 10:00-12:00' && r[0].teacher === 'Prof. Rao' && r[0].room === 'L-2', r);
r = join([row('10:00', '11:00'), row('11:00', '12:00', { type: 'lecture' })]);
check('a half named "Lab" but typed as a lecture still joins, as a lab', times(r) === 'APP Lab 10:00-12:00' && r[0].type === 'lab', r);
for (const name of ['Physics Laboratory', 'Physics Laboratories', 'Physics Labs', 'Physics Practical', 'Physics Practicals']) {
  r = join([row('10:00', '11:00', { subject: name, type: 'lecture' }), row('11:00', '12:00', { subject: name, type: 'lecture', room: '' })]);
  check(`"${name}" counts as a lab`, r.length === 1, r);
}
r = join([row('10:00', '11:00', { subject: 'APP Lab (A1)' }), row('10:00', '11:00', { subject: 'OS Lab (A2)', room: 'L-3' }),
  row('11:00', '12:00', { subject: 'APP Lab (A1)' }), row('11:00', '12:00', { subject: 'OS Lab (A2)', room: 'L-3' })]);
check('two groups at the same time: each lab is joined', times(r) === 'APP Lab (A1) 10:00-12:00 | OS Lab (A2) 10:00-12:00', r);

r = join([row('10:00', '11:00'), row('11:00', '12:00', { room: 'L-9' })]);
check('a different room is a different class', r.length === 2, r);
r = join([row('10:00', '11:00'), row('11:00', '12:00', { teacher: 'Prof. Shah' })]);
check('a different teacher is a different class', r.length === 2, r);
r = join([row('10:00', '11:00', { batches: ['A1'] }), row('11:00', '12:00', { batches: ['A2'] })]);
check('a different group is a different class', r.length === 2, r);
r = join([row('10:00', '11:00'), row('11:15', '12:15')]);
check('a break between them keeps them apart', r.length === 2, r);
r = join([row('10:00', '11:00', { subject: 'APP', type: 'lecture' }), row('11:00', '12:00')]);
check('a lecture followed by its lab stays two classes', r.length === 2, r);
r = join([row('10:00', '11:00', { subject: 'APP', type: 'lecture' }), row('11:00', '12:00', { subject: 'APP', type: 'lecture', room: '' })]);
check('two lectures with a missing detail stay two', r.length === 2, r);
r = join([row('10:00', '12:00', { subject: 'APP', type: 'lecture' })]);
check('a 2-hour lecture is not turned into a lab', times(r) === 'APP 10:00-12:00' && r[0].type === 'lecture', r);
r = join([row('10:00', '11:00', { room: '' }), row('10:00', '11:00', { room: 'L-5' }), row('11:00', '12:00', { room: 'L-5' })]);
check('an exact match wins over one with a missing room', r.length === 2 && r.some(x => x.room === 'L-5' && x.end === '12:00') && r.some(x => x.room === '' && x.end === '11:00'), r);
r = join([row('10:00', '11:00', { room: 'L-1' }), row('10:00', '11:00', { room: 'L-5' }), row('11:00', '12:00', { room: '' })]);
check('two possible first halves: nothing is guessed', r.length === 3, r);

console.log(fails ? `\n${fails} failed` : '\nAll lab halves checks passed');
process.exit(fails ? 1 : 0);
