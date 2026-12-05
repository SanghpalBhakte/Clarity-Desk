// Class ids (#537): a class's mark key carries its id, while still starting
// with "code_time" so subject counts and Declutter keep reading it; classes
// saved before ids keep their old key; a re-scan keeps an unchanged class's id.
import { loadApp } from './app-loader.mjs';

const T = JSON.stringify;
const { attendanceKeyFor, carryClassIds, attV2SlotFromKey, getSubjectAttendanceV1 } = loadApp(
  ['attendanceKeyFor', 'carryClassIds', 'attV2SlotFromKey', 'getSubjectAttendanceV1'],
  { store: { cos_attendance: T({ '2026-11-09': { QA101_1000ik3f9a2: 'attended', QA101_1100: 'skipped', QA101_1200ab12cdx: 'attended' } }) } });

let failed = 0;
const check = (name, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) failed++; };

check('a class saved before ids keeps its old key', attendanceKeyFor({ code: 'QA101', subject: 'Optics', time: '10:00' }) === 'QA101_1000');
check('a codeless old class keeps its name key', attendanceKeyFor({ code: '', subject: 'Data Lab', time: '9:30' }) === 'DataLab_930');
check('a class with an id: "code_time" then "i" + id', attendanceKeyFor({ code: 'QA101', subject: 'Optics', time: '10:00', cid: 'k3f9a2' }) === 'QA101_1000ik3f9a2');
check('two classes in one slot with different ids get different keys',
  attendanceKeyFor({ code: 'SUB', subject: 'Geology', time: '10:00', cid: 'aa11' }) !== attendanceKeyFor({ code: 'SUB', subject: 'Ecology', time: '10:00', cid: 'bb22' }));

check('the v2 slot reader understands an id key', attV2SlotFromKey('QA101_1000ik3f9a2') === '10:00');
check('the v2 slot reader still reads old and extra-class keys', attV2SlotFromKey('QA101_1000') === '10:00' && attV2SlotFromKey('DataStructures_1015x') === '10:15');

const counts = getSubjectAttendanceV1({ name: 'Optics', code: 'QA101' });
check('subject counts include marks under id keys and old keys', counts.present === 2 && counts.absent === 1);

const oldTT = { 3: [
  { time: '10:00', subject: 'Optics', code: 'QA101', cid: 'keep01' },
  { time: '11:00', subject: 'Geology', code: '' },
  { time: '12:00', subject: 'History', code: 'HIS', cid: 'gone01' }
] };
const newTT = { 3: [
  { time: '10:00', subject: 'Optics', code: 'QA101' },
  { time: '11:00', subject: 'Geology', code: '' },
  { time: '12:00', subject: 'Economics', code: 'HIS' },
  { time: '13:00', subject: 'Optics', code: 'QA101' }
] };
carryClassIds(newTT, oldTT);
const [optics, geology, econ, optics2] = newTT[3];
check('re-scan: an unchanged class keeps its id', optics.cid === 'keep01');
check('re-scan: an unchanged class saved before ids stays without one (old marks still show)', !('cid' in geology));
check('re-scan: a replaced class gets a new id', !!econ.cid && econ.cid !== 'gone01');
check('re-scan: a class at another time is new, even with the same name', !!optics2.cid && optics2.cid !== 'keep01');
check('ids use only letters and digits', /^[a-z0-9]+$/.test(econ.cid));

if (failed) { console.log(`\n${failed} class id check(s) failed.`); process.exit(1); }
console.log('\nAll class id checks passed.');
