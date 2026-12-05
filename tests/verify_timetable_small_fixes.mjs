// Timetable small fixes (#538): a class that ends at or before it starts is
// caught, and save messages count teaching classes only, not breaks.
import { loadApp } from './app-loader.mjs';

const { classTimesBackwards, classCountLabel } = loadApp(['classTimesBackwards', 'classCountLabel']);

let failed = 0;
const check = (name, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) failed++; };

check('15:00 to 14:00 is backwards', classTimesBackwards('15:00', '14:00'));
check('10:00 to 10:00 is backwards', classTimesBackwards('10:00', '10:00'));
check('2:00 PM to 1:00 PM is backwards', classTimesBackwards('2:00 PM', '1:00 PM'));
check('11:30 to 12:30 is fine', !classTimesBackwards('11:30', '12:30'));
check('12:00 to 1:00 (an afternoon hour) is fine', !classTimesBackwards('12:00', '1:00'));
check('times the parser cannot read are left to the other checks', !classTimesBackwards('soon', 'later'));

const day = [
  { subject: 'Biology', code: 'BIO', type: 'lecture' },
  { subject: 'Recess', type: 'lecture' },
  { subject: 'History', code: 'HIS', type: 'lecture' },
  { subject: 'Biology', code: 'BIO', type: 'lab' },
  { subject: 'Lunch Break', type: 'lecture' },
  { subject: 'History', code: 'HIS', type: 'lecture' },
];
check('Biology / Recess / History x2: "4 classes and 2 breaks", not 6', classCountLabel(day) === '4 classes and 2 breaks');
check('no breaks: just the classes', classCountLabel(day.filter((c) => !/Recess|Break/.test(c.subject))) === '4 classes');
check('one of each is singular', classCountLabel([day[0], day[1]]) === '1 class and 1 break');
check('a free period counts as a break, not a class', classCountLabel([{ subject: 'Off', type: 'off' }]) === '0 classes and 1 break');

if (failed) { console.log(`\n${failed} timetable small-fix check(s) failed.`); process.exit(1); }
console.log('\nAll timetable small-fix checks passed.');
