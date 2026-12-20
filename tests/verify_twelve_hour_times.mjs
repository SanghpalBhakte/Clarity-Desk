// ==================================================================
// Clarity Desk: class times and the live clock agree on 12-hour time (#669)
// ==================================================================
// Two functions make 12-hour AM/PM times: formatDisplayTime (class times,
// stored as "HH:MM") and formatLiveClockParts (the ticking clock, from a Date).
// One table of times runs through both, so neither can drift from the other
// or from 12-hour AM/PM. The expected strings are written out by hand.
// ==================================================================
import { loadApp } from './app-loader.mjs';

const app = loadApp(['formatDisplayTime', 'formatLiveClockParts']);
let failed = 0, passed = 0;
const check = (name, got, want) => {
  if (got === want) { passed++; return; }
  failed++; console.log(`✗ [FAIL] ${name}: got "${got}", want "${want}"`);
};

// [hour 0-23, minute, what the student sees]
const BOTH = [
  [0, 0, '12:00 AM'],    // midnight
  [0, 30, '12:30 AM'],
  [1, 5, '1:05 AM'],     // single-digit minute keeps its zero
  [9, 5, '9:05 AM'],
  [11, 59, '11:59 AM'],
  [12, 0, '12:00 PM'],   // noon
  [12, 30, '12:30 PM'],
  [13, 45, '1:45 PM'],
  [18, 0, '6:00 PM'],
  [23, 59, '11:59 PM'],
];
for (const [h, m, want] of BOTH) {
  const hhmm = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  check(`class time ${hhmm}`, app.formatDisplayTime(hhmm), want);
  check(`clock ${hhmm}`, app.formatLiveClockParts(new Date(2026, 10, 10, h, m)).timeStr, want);
}

// Class times only: what timetable reading and typed times can hand over.
const CLASS_ONLY = [
  ['9:05', '9:05 AM'],         // no leading zero
  [' 14:10 ', '2:10 PM'],      // spaces around
  ['9:05 am', '9:05 AM'],      // a suffix already there is kept, in capitals
  ['12:00 pm', '12:00 PM'],
  ['11:30 PM', '11:30 PM'],
  ['09:05 AM', '9:05 AM'],
  ['', ''],                    // nothing stays nothing
  ['TBA', 'TBA'],              // not a time: shown as written
];
for (const [input, want] of CLASS_ONLY) check(`class time "${input}"`, app.formatDisplayTime(input), want);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
console.log('12-hour time checks passed.');
