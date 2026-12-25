// ==================================================================
// Clarity Desk: one printed box, several classes (Read on this phone)
// ==================================================================
// Many colleges print a lab box as one line per lab group. All text here is
// made up; the same shapes on real pictures are scored by `npm run test:ocr-kit`.
import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { fileURLToPath } from 'url';
import { withTimetableOcr } from './lazy-modules.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const stub = () => ({ style: {}, classList: { add() {}, remove() {} }, addEventListener() {}, appendChild() {}, querySelector: () => null, querySelectorAll: () => [] });
globalThis.window = globalThis;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {}, clear() {} };
globalThis.document = { ...stub(), readyState: 'loading', getElementById: stub, createElement: stub, body: stub(), documentElement: stub(), head: stub() };
globalThis.requestAnimationFrame = () => 0;
if (!globalThis.addEventListener) globalThis.addEventListener = () => {};
const app = fs.readFileSync(`${ROOT}/app.js`, 'utf8').replace(/import\s+\{[^}]*\}\s+from\s+['"][^'"]*['"];?/g,
  'const STUDENT = {}, TIMETABLE = {}, EMPTY_TIMETABLE = {}, ASSIGNMENTS = [], NOTICES = [], QUICK_LINKS = [];');
const api = new Function(`${withTimetableOcr(app)}\nreturn TimetableOcr;`)();

let passed = 0, failed = 0;
const test = (name, fn) => {
  try { fn(); passed++; console.log(`✓ ${name}`); } catch (e) { failed++; console.error(`✗ ${name}\n  ${e.message.split('\n').slice(0, 12).join('\n  ')}`); }
};
// The other boxes of the table show how it is printed (learnCellShape).
const table = (...boxes) => api.learnCellShape(boxes.map(text => ({ text })));
const read = (text, shape = table(text), staff = {}) => api.splitRuledCell(text, staff, shape)
  .map(e => [e.subject, e.batch, e.room || '', e.teacher, ...(e.guessed || e.doubt ? ['Check'] : [])]);

// ── Lab groups, one line each ─────────────────────────────────
test('three lab groups on three lines are three classes', () => {
  assert.deepStrictEqual(read('Maths II D1 W101 AB\nPhysics D2 A107 CD\nStatistics D3 A104 EF'),
    [['Maths II', 'D1', 'W101', 'AB'], ['Physics', 'D2', 'A107', 'CD'], ['Statistics', 'D3', 'A104', 'EF']]);
});
test('a room or teacher that wrapped to the next line stays with its class', () => {
  assert.deepStrictEqual(read('Maths II D1 W101\nAB\nPhysics D2\nA107 CD'),
    [['Maths II', 'D1', 'W101', 'AB'], ['Physics', 'D2', 'A107', 'CD']]);
});
test('the group first, a colon and the teacher in brackets', () => {
  assert.deepStrictEqual(read('B1: DSAL (MP) 6218\nB2: MAL (DF) 6104'), [['DSAL', 'B1', '6218', 'MP'], ['MAL', 'B2', '6104', 'DF']]);
});
test('the first group read as "Bl" or the second as "BZ" is put right beside the others', () => {
  assert.deepStrictEqual(read('Bl: DSAL (MP) 6218\nB2: MAL (DF) 6104').map(c => c[1]), ['B1', 'B2']);
  assert.deepStrictEqual(read('Web Al W501 AB\nWorkshop AZ W502 CD\nPhysics A3 W503 EF').map(c => c[1]), ['A1', 'A2', 'A3']);
});
test('"Al" in a name is AI, not group A1', () => {
  assert.deepStrictEqual(read('Int Al & ML A3 W504 RR\nPhysics A2 W505 CD')[0], ['Int AI & ML', 'A3', 'W504', 'RR']);
});
test('letters past D are groups once the table shows them side by side twice', () => {
  const box = 'Physics G1 A107 AB\nMaths G2 W101 CD\nStatistics G3 A104 EF';
  assert.deepStrictEqual(read(box, table(box, 'Maths G1 W101 CD\nPhysics G2 A107 AB')).map(c => c.slice(0, 2)), [['Physics', 'G1'], ['Maths', 'G2'], ['Statistics', 'G3']]);
  assert.ok(read(box, table(box)).every(c => !c[1]), 'one box alone is not enough');
});
test('one class for two lab groups keeps both', () => {
  assert.deepStrictEqual(read('DT Tut-B1 & B2\n6102CR'), [['DT Tut', 'B1, B2', '6102CR', '']]);
});
test('a name printed once above its groups is shared by them', () => {
  assert.deepStrictEqual(read('DSA Lab\nB1 6218 MP\nB2 6104 DF'), [['DSA Lab', 'B1', '6218', 'MP'], ['DSA Lab', 'B2', '6104', 'DF']]);
});
test('a class whose group was not read is still shown, marked Check', () => {
  assert.deepStrictEqual(read('Maths II W101 AB\nPhysics D2 A107 CD\nStatistics D3 A104 EF'),
    [['Maths II', '', 'W101', 'AB', 'Check'], ['Physics', 'D2', 'A107', 'CD'], ['Statistics', 'D3', 'A104', 'EF']]);
  assert.deepStrictEqual(read('Physics D2 A107 CD\nMaths II W101 AB\nStatistics D3 A104 EF').map(c => [c[0], c[1], c[4]]),
    [['Physics', 'D2', undefined], ['Maths II', '', 'Check'], ['Statistics', 'D3', undefined]]);
});
test('two classes run together on one line say Check', () => {
  assert.ok(read('Maths II D1 W101 AB Physics\nStatistics D3 A104 EF')[0].includes('Check'));
});
test('two lab groups whose line break was lost are still two classes, marked Check', () => {
  assert.deepStrictEqual(read('DSA B1 W101 AB OS B2 W102 CD'), [['DSA', 'B1', 'W101', 'AB', 'Check'], ['OS', 'B2', 'W102', 'CD', 'Check']]);
  assert.deepStrictEqual(read('Maths II B1 W101 Cont. India B2 W102 CD'), [['Maths II', 'B1', 'W101', '', 'Check'], ['Cont. India', 'B2', 'W102', 'CD', 'Check']]);
  assert.deepStrictEqual(read('B1 DSA W101 B2 OS W102'), [['DSA', 'B1', 'W101', '', 'Check'], ['OS', 'B2', 'W102', '', 'Check']]);
  for (const t of ['DSA B1 W101 OS B2 W102', 'DSA B1 W101 AB CD', 'DT B1 W101 B2 W102']) assert.ok(read(t).every(c => c.includes('Check')), t);
});
test('a subject code before a lab group is the subject, not a room', () => {
  assert.deepStrictEqual(read('CS301 B1 AB\nCS302 B2 CD'), [['CS301', 'B1', '', 'AB'], ['CS302', 'B2', '', 'CD']]);
  assert.ok(read('W101 B1 AB\nW102 B2 CD').every(c => c.includes('Check')), 'a room, then only initials');
});
test('a class printed on four short lines is no break', () => {
  assert.deepStrictEqual(read('DS\nB1\nW101\nAB'), [['DS', 'B1', 'W101', 'AB']]);
  for (const t of ['S\nH\n[0]\nR\nT\nB\nR\nE\nA\nK', 'L\nu\nN\nC\nH', 'LU\nNC\nH\nBR\nEA\nK', '.\nv\n~\n«\n"\nLJ\nA\n1']) assert.deepStrictEqual(read(t), [], t);
});
test('"SUB - A2 (XYZ)" is read exactly as before', () => {
  for (const text of ['QA - A2 (ABC) WEB - B2 (DEF)\nDB - C2 (GHI)', 'DS-AI-B2 (ABC)', 'QA - A2 (ABC) WEB B2 DEF', 'Recess', 'OE - 3', 'Al\nViL']) {
    assert.deepStrictEqual(api.splitRuledCell(text, {}, table(text)), api.parseRuledCellText(text));
  }
});
test('a break written downwards, or nothing at all, is no class', () => {
  assert.deepStrictEqual(read('L\nU\nN\nC\nH'), []);
  assert.deepStrictEqual(read('R\nE\nC\nE\nSS'), []);
  assert.deepStrictEqual(read(''), []);
  assert.deepStrictEqual(read('--\n| _'), []);
});

// ── One class: its room and teacher come out of the name ──────
test('name, room and teacher, on their own lines or together', () => {
  assert.deepStrictEqual(read('Data Structures\nB-201'), [['Data Structures', '', 'B-201', '']]);
  assert.deepStrictEqual(read('Cont. India\nW101\nAM'), [['Cont. India', '', 'W101', 'AM']]);
  assert.deepStrictEqual(read('ED & Workshop\nW101 AMA'), [['ED & Workshop', '', 'W101', 'AMA']]);
  assert.deepStrictEqual(read('Operating Systems B-203'), [['Operating Systems', '', 'B-203', '']]);
  assert.deepStrictEqual(read('DSA(MP)\n6103CR'), [['DSA', '', '6103CR', 'MP']]);
});
test('one lab group alone in its box', () => {
  assert.deepStrictEqual(read('Maths II D1 W201 MP'), [['Maths II', 'D1', 'W201', 'MP']]);
});
test('a misread room is recognised by its place when the other boxes show one there', () => {
  const others = ['Data Structures\nB-201', 'Operating Systems\nB-202', 'Physics\nB-203', 'Chemistry\nB-204', 'Statistics\nB-205'];
  assert.deepStrictEqual(read('Operating Systems\n8-202', table('Operating Systems\n8-202', ...others)), [['Operating Systems', '', '', '']], 'a room not read clearly stays blank');
  assert.deepStrictEqual(read('Cont. India\nWiol\nAM', table('Cont. India\nWiol\nAM', ...others)), [['Cont. India', '', '', 'AM']]);
  assert.deepStrictEqual(read('Wrt.Com\nWin ADS', table('Wrt.Com\nWin ADS', ...others)), [['Wrt.Com', '', '', 'ADS', 'Check']]);
  assert.deepStrictEqual(read('Business\nManagement', table('Business\nManagement', ...others)), [['Business Management', '', '', '']], 'a second line of words is not a room');
});
test('teacher initials under a short code, when most boxes are printed that way', () => {
  const others = ['EC\nJGG', 'EM\nVGJ', 'BEEE\nCBI', 'IKS\nRST', 'EC\nJGG'];
  assert.deepStrictEqual(read('EM\nvGi', table('EM\nvGi', ...others), { VGI: 'Prof. V' }), [['EM', '', '', 'VGI']]);
  assert.deepStrictEqual(read('EM\nvGi', table('EM\nvGi', ...others)), [['EM', '', '', '', 'Check']], 'unknown initials are not made up');
});
test('a number under a subject is no room when the table prints teachers there', () => {
  const others = ['EC\nJGG', 'EM\nVGJ', 'BEEE\nCBI', 'IKS\nRST', 'EC\nJGG'];
  assert.deepStrictEqual(read('EC\n166.', table('EC\n166.', ...others)), [['EC', '', '', '', 'Check']]);
  assert.deepStrictEqual(read('EC\n1GG', table('EC\n1GG', ...others)), [['EC', '', '', '', 'Check']]);
});
test('a teacher printed with a title', () => {
  assert.deepStrictEqual(read('COI\nAdv. Asha\nJoshi'), [['COI', '', '', 'Adv. Asha Joshi']]);
  assert.deepStrictEqual(read('Physics\nDr. A. Rao W101'), [['Physics', '', 'W101', 'Dr. A. Rao']]);
});
test('two classes with titled teachers in one box say Check', () => {
  assert.ok(read('Maths\nDr. A. Rao\nPhysics\nDr. B. Sen').some(c => c[4] === 'Check'));
  assert.deepStrictEqual(read('Physics\nDr. A. Rao & Dr. B. Sen'), [['Physics', '', '', 'Dr. A. Rao & Dr. B. Sen']]);
});
test('lab groups joined by a slash or a comma', () => {
  assert.deepStrictEqual(read('DT Lab B1/B2 W101'), [['DT Lab', 'B1, B2', 'W101', '']]);
  assert.deepStrictEqual(read('DT Lab B1,B2\nW101'), [['DT Lab', 'B1, B2', 'W101', '']]);
});
test('a division before several lab groups is not part of the name', () => {
  assert.deepStrictEqual(read('Community Work-\nAl-C2,D2(XYZ)'), [['Community Work', 'C2, D2', '', 'XYZ']]);
});
test('"Batch B1 DBMS Lab": the subject after the group is not a teacher', () => {
  assert.deepStrictEqual(read('Batch B1 DBMS Lab\nBatch B2 OS Lab'), [['DBMS Lab', 'B1', '', ''], ['OS Lab', 'B2', '', '']]);
  assert.ok(read('Physics W101 DBMS Lab')[0].includes('Check'));
});
test('"Maths - II" is Maths II, not Maths taught by II', () => {
  assert.deepStrictEqual(read('Maths - II'), [['Maths-II', '', '', '']]);
  assert.deepStrictEqual(read('Maths - II\nW101'), [['Maths-II', '', 'W101', '']]);
});
test('"CS 301" is a code when the room is printed too, and says Check when it could be either', () => {
  assert.deepStrictEqual(read('CS 301\nW101\nAB'), [['CS 301', '', 'W101', 'AB']]);
  assert.ok(read('CS 301\nAB')[0].includes('Check'));
  assert.ok(!api.nameLooksJoined('CS 301'));
});
test('rooms printed as CR-5, LH-12 or LAB-3', () => {
  assert.deepStrictEqual(read('DBMS\nCR-5\nAB'), [['DBMS', '', 'CR-5', 'AB']]);
  assert.deepStrictEqual(read('DBMS B1 LAB-3 AB\nOS B2 LH-12 CD'), [['DBMS', 'B1', 'LAB-3', 'AB'], ['OS', 'B2', 'LH-12', 'CD']]);
  assert.deepStrictEqual(read('OE-1\nW101'), [['OE-1', '', 'W101', '']]);
});
test('two teachers, or initials and a surname, in one bracket; a slash in the name', () => {
  assert.deepStrictEqual(read('DBMS Lab (ABR/CDS)\nW101'), [['DBMS Lab', '', 'W101', 'ABR/CDS']]);
  assert.deepStrictEqual(read('DBMS (A. B. Rao)\nW101'), [['DBMS', '', 'W101', 'A. B. Rao']]);
  assert.deepStrictEqual(read('Physics / Chemistry\nW101'), [['Physics / Chemistry', '', 'W101', '']]);
});
test('L1 and L2 beside lab groups B1 and B2 are rooms, not more lab groups', () => {
  const box = 'DSA Lab B1 L1\nOS Lab B2 L2', shape = table(box, 'OS Lab B1 L2\nDSA Lab B2 L1', 'Physics\nW101');
  assert.deepStrictEqual(read(box, shape), [['DSA Lab', 'B1', 'L1', ''], ['OS Lab', 'B2', 'L2', '']]);
});
test('two different teachers in brackets: which one is right is not known', () => {
  assert.deepStrictEqual(read('OE-(DS)\nPoSE(AAM)\n6102CR').map(c => c[4]), ['Check']);
});
test('a group and a room printed without a space, and a 1 read as I in a room', () => {
  assert.deepStrictEqual(read('Chemistry A1A110 AD\nWrt.Com A3WI02 SP'), [['Chemistry', 'A1', 'A110', 'AD'], ['Wrt.Com', 'A3', 'W102', 'SP']]);
  assert.deepStrictEqual(read('Physics\nWi01\nAB'), [['Physics', '', 'W101', 'AB']]);
});
test('a room printed with a space in it, without taking a letter from the name', () => {
  assert.deepStrictEqual(read('Maths II E3 D214 A MP\nCont. India E2 W 104 AM', { ...api.learnCellShape([]), groupLetters: ['E'] }),
    [['Maths II', 'E3', 'D214A', 'MP'], ['Cont. India', 'E2', 'W104', 'AM']]);
  assert.deepStrictEqual(read('Programming in C 101'), [['Programming in C', '', '101', '']]);
});
test('rooms named like lab groups (C4) are rooms when every class has one', () => {
  const boxes = ['Data Structures\nC4\nABC', 'Physics\nC2\nDEF', 'Chemistry\nB1\nGHI', 'Statistics\nC4\nJKL', 'Web Design\nA3\nMNO'];
  // C4 could also be a lab group, so the student is asked.
  assert.deepStrictEqual(read(boxes[0], table(...boxes)), [['Data Structures', '', 'C4', 'ABC', 'Check']]);
  // A sheet where only a few boxes are for one lab group keeps the groups.
  const few = ['DS Lab\nB1\nABC', 'Physics\nW101\nDEF', 'Chemistry\nW102\nGHI', 'Statistics\nW103\nJKL', 'Web Design\nW104\nMNO'];
  assert.deepStrictEqual(read(few[0], table(...few)), [['DS Lab', 'B1', '', 'ABC']]);
});
test('a table of labs, each with its lab group on a line of its own, keeps the groups', () => {
  for (const kind of ['Lab', 'Practical', 'Tut.']) {
    const labs = ['DSA', 'OS', 'DBMS', 'CN', 'WEB'].map((n, i) => `${n} ${kind}\nB${i % 3 + 1}\nABC`);
    assert.deepStrictEqual(labs.map(t => read(t, table(...labs))[0].slice(1)), ['B1', 'B2', 'B3', 'B1', 'B2'].map(b => [b, '', 'ABC']), kind);
  }
  // No "Lab" printed: a room or a lab group? Never Ready.
  const bare = ['DSA\nB1\nABC', 'OS\nB2\nDEF', 'DBMS\nB3\nGHI', 'CN\nB1\nJKL', 'WEB\nB2\nMNO'];
  assert.ok(bare.every(t => read(t, table(...bare)).every(c => c.includes('Check'))));
  // A lab among lectures whose rooms look like lab groups.
  const mixed = ['Physics\nC4\nDEF', 'Chemistry\nC2\nGHI', 'Statistics\nC4\nJKL', 'Maths\nC2\nPQR', 'DSA Lab\nB1\nABC'];
  assert.ok(read(mixed[4], table(...mixed))[0].includes('Check'));
});
test('electives in one box, each with its room, are separate classes to check', () => {
  assert.deepStrictEqual(read('Robotics W101 Drones W102'), [['Robotics', '', 'W101', '', 'Check'], ['Drones', '', 'W102', '', 'Check']]);
});
test('a name that ends like a group is still one class, and says Check', () => {
  assert.deepStrictEqual(read('Chemistry Unit B2'), [['Chemistry Unit', 'B2', '', '', 'Check']]);
  assert.deepStrictEqual(read('Chemistry Unit K2\nW101'), [['Chemistry Unit K2', '', 'W101', '']]);
});
test('words that only look like a teacher or a room', () => {
  assert.deepStrictEqual(read('Physics (Lab)\nW101 AB'), [['Physics (Lab)', '', 'W101', 'AB']]);
  assert.deepStrictEqual(read('Physics W101 LAB'), [['Physics LAB', '', 'W101', '']]);
  assert.deepStrictEqual(read('Physics\nRoom 304'), [['Physics', '', '304', '']]);
  assert.deepStrictEqual(read('W101 Physics'), [['Physics', '', 'W101', '']]);
  assert.deepStrictEqual(read('Physics B-203, B-204'), [['Physics', '', 'B-203, B-204', '']]);
});
test('a subject printed as a code with a number is not a room', () => {
  assert.deepStrictEqual(read('CS301\nW101\nAB'), [['CS301', '', 'W101', 'AB']]);
  assert.deepStrictEqual(read('CS301\nAB'), [['CS301', '', '', 'AB']]);
  assert.deepStrictEqual(read('CS301 Operating Systems\nW101'), [['CS301 Operating Systems', '', 'W101', '']]);
});
test('a box where only the room was read says Check', () => {
  assert.ok(read('W101')[0].includes('Check'));
});
test('a plain name, a numbered name and a long name are left alone', () => {
  for (const name of ['Data Structures', 'Open Elective 1', 'Engineering Mathematics 3', 'Design and Analysis of Algorithms']) {
    assert.deepStrictEqual(read(name), [[name, '', '', '']]);
  }
});

// ── From the boxes to the review's rows ───────────────────────
// Five days down, four classes across. `week` lists each day's box texts; a box
// not listed is "Chemistry / W101 / AB".
const HOURS = [['9:00 AM', '10:00 AM'], ['10:00 AM', '11:00 AM'], ['11:00 AM', '12:00 PM'], ['12:00 PM', '1:00 PM']];
function readerRows(week, confidence = 90) {
  const box = (col, row, text) => ({ x0: col * 100, x1: col * 100 + 100, y0: row * 60, y1: row * 60 + 60, text, confidence, hasInk: true });
  const cells = [box(0, 0, 'DAY'), ...HOURS.map((h, i) => box(i + 1, 0, h.join('\n')))];
  ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'].forEach((d, r) => {
    cells.push(box(0, r + 1, d));
    HOURS.forEach((_, i) => cells.push(box(i + 1, r + 1, (week[d.slice(0, 3)] || [])[i] ?? 'Chemistry\nW101\nAB')));
  });
  return api.rowsFromRuledCells(cells, [], {}, {});
}
// As the review gets them: what the reader worked out (.filled) says Check there.
const rowsOf = (...a) => readerRows(...a).map(({ filled, ...r }) => ({ ...r, isUncertain: r.isUncertain || !!filled }));
const on = (rows, day, time) => rows.filter(r => r.day === day && r.time === time);

test('a lab box becomes one row per lab group, each with its own room and teacher', () => {
  const rows = on(rowsOf({ MON: ['Maths II D1 W101 AB\nPhysics D2 A107 CD\nStatistics D3 A104 EF'] }), 'Mon', '09:00');
  assert.deepStrictEqual(rows.map(r => [r.subject, r.batches, r.room, r.teacher, r.type, r.isUncertain]), [
    ['Maths II Lab', ['D1'], 'W101', 'Prof. AB', 'lab', false], ['Physics Lab', ['D2'], 'A107', 'Prof. CD', 'lab', false], ['Statistics Lab', ['D3'], 'A104', 'Prof. EF', 'lab', false]]);
});
test('a class for two lab groups keeps both, and a class for everyone has none', () => {
  const rows = rowsOf({ MON: ['DT Tut-B1 & B2\n6102CR'] });
  assert.deepStrictEqual(on(rows, 'Mon', '09:00').map(r => r.batches), [['B1', 'B2']]);
  assert.deepStrictEqual(on(rows, 'Tue', '09:00').map(r => [r.subject, r.batches || [], r.room, r.isUncertain]), [['Chemistry', [], 'W101', false]]);
});
test('a printed name keeps all its words', () => {
  assert.strictEqual(on(rowsOf({ MON: ['Int AI & ML\nW202\nCD'] }), 'Mon', '09:00')[0].subject, 'Int AI & ML');
});
test('an unclear Roman numeral takes the longest reading, and every one says Check', () => {
  const rows = rowsOf({ MON: ['Maths III\nB-204'], TUE: ['Maths ll\nB-204'], WED: ['Maths Ill\nB-202'], THU: ['Maths lI\nB-201'] }).filter(r => /Maths/.test(r.subject));
  assert.deepStrictEqual(rows.map(r => [r.subject, r.isUncertain]), Array(4).fill(['Maths III', true]));
});
test('Roman numerals read clearly are left as printed', () => {
  const rows = rowsOf({ MON: ['Maths II\nW101'], TUE: ['Maths II\nW101'] }).filter(r => /Maths/.test(r.subject));
  assert.deepStrictEqual(rows.map(r => [r.subject, r.isUncertain]), Array(2).fill(['Maths II', false]));
  const both = rowsOf({ MON: ['Maths I\nW101'], TUE: ['Maths II\nW101'] }).filter(r => /Maths/.test(r.subject));
  // The app's shared name clean-up shows "Maths I" as "Maths"; what matters here is that it never turns into II.
  assert.deepStrictEqual(both.map(r => [r.subject, r.isUncertain]), [['Maths', false], ['Maths II', false]]);
});
test('"Maths 11" is Maths II, marked Check; "Elective 1" stays', () => {
  const rows = rowsOf({ MON: ['Maths 11\nW101'], TUE: ['Maths 11\nW101'], WED: ['Elective 1\nW101'], THU: ['Elective 1\nW101'] });
  assert.deepStrictEqual(rows.filter(r => /Maths/.test(r.subject)).map(r => [r.subject, r.isUncertain]), Array(2).fill(['Maths II', true]));
  assert.deepStrictEqual(rows.filter(r => /Elective/.test(r.subject)).map(r => [r.subject, r.isUncertain]), Array(2).fill(['Elective 1', false]));
});
test('a teacher with a title keeps it once', () => {
  assert.strictEqual(on(rowsOf({ MON: ['Physics\nDr. A. Rao\nW101'] }), 'Mon', '09:00')[0].teacher, 'Dr. A. Rao');
});
test('"Maths IT" is Maths II only when the table also shows a clear Maths II', () => {
  const rows = rowsOf({ MON: ['Maths IT\nW101'], TUE: ['Maths II\nW101'] }).filter(r => /Maths/.test(r.subject));
  assert.deepStrictEqual(rows.map(r => [r.subject, r.isUncertain]), Array(2).fill(['Maths II', true]));
  const alone = rowsOf({ MON: ['Elements of IT\nW101'], TUE: ['Elements of IT\nW102'] }).filter(r => /Elements/.test(r.subject));
  assert.deepStrictEqual(alone.map(r => [r.subject, r.isUncertain]), Array(2).fill(['Elements of IT', false]));
});
test('"COl" is COI, and says Check unless COI is read elsewhere', () => {
  assert.deepStrictEqual(on(rowsOf({ MON: ['COl\nW101'] }), 'Mon', '09:00').map(r => [r.code, r.isUncertain]), [['COI', true]]);
  assert.deepStrictEqual(on(rowsOf({ MON: ['COl\nW101'], TUE: ['COI\nW101'] }), 'Mon', '09:00').map(r => [r.code, r.isUncertain]), [['COI', false]]);
});
test('a rare spelling beside a common one takes the common one, marked Check', () => {
  const rows = rowsOf({ MON: ['Chemlstry\nW101\nAB'] });
  assert.deepStrictEqual(on(rows, 'Mon', '09:00').map(r => [r.subject, r.isUncertain]), [['Chemistry', true]]);
  assert.ok(on(rows, 'Tue', '09:00').every(r => !r.isUncertain));
});
test('two real subjects with close names both stay', () => {
  const rows = rowsOf({ MON: ['Biology\nW101', 'Biology\nW101', 'Biology\nW101'], TUE: ['Geology\nW102'], WED: ['Maths I\nW101'], THU: ['Maths II\nW101', 'Maths II\nW101'] });
  assert.deepStrictEqual(on(rows, 'Tue', '09:00').map(r => r.subject), ['Geology']);
  assert.deepStrictEqual(on(rows, 'Wed', '09:00').map(r => r.subject), ['Maths']);
});
test('only a look-alike misreading is put right: real subjects one letter apart both stay', () => {
  for (const [rare, common] of [['Organic Chemistry', 'Inorganic Chemistry'], ['Macro Economics', 'Micro Economics'], ['Geology Theory', 'Biology Theory'],
    ['Elective-2', 'Elective-1'], ['BTCOC302', 'BTCOC301'], ['Mechanics-I', 'Mechanics-II']]) {
    const rows = rowsOf({ MON: [`${rare}\nW101\nAB`], TUE: Array(4).fill(`${common}\nW101\nAB`) }), one = on(rows, 'Mon', '09:00')[0], many = on(rows, 'Tue', '09:00')[0];
    assert.ok(one.subject !== many.subject && !one.isUncertain, `${rare} / ${common} -> ${one.subject}, ${one.isUncertain}`);
  }
});
test('"Elective l" beside "Elective 1" is a 1, not an I', () => {
  const rows = rowsOf({ MON: ['Elective 1\nW101'], TUE: ['Elective l\nW101'] }).filter(r => /Elective/.test(r.subject));
  assert.deepStrictEqual(rows.map(r => r.subject), ['Elective 1', 'Elective 1']);
  assert.ok(rows[1].isUncertain);
});
test('a name with a second class or a room still in it never says Ready', () => {
  for (const name of ['Maths II Physics L3', 'DSA 6103CR', 'Int 10 Web Prg', 'Env Sci Physics Q3A109', 'One two three four five six seven eight']) assert.ok(api.nameLooksJoined(name), name);
  for (const name of ['Data Structures', 'Maths II', 'OE-1', 'Open Elective 1', 'Engineering Mathematics 3', 'CS301', 'CS301 Operating Systems', '3D Printing', 'Industry 4.0', 'C++', 'Design and Analysis of Algorithms']) assert.ok(!api.nameLooksJoined(name), name);
});
test('a table that prints only subject codes is not all Check', () => {
  const rows = rowsOf({ MON: ['CSE-301', 'CS301', 'W101', 'CSE-301\nCSE-302'] });
  assert.deepStrictEqual(['09:00', '10:00', '11:00', '12:00'].map(t => on(rows, 'Mon', t).some(r => r.isUncertain)), [false, false, true, true]);
});
test('a doubt about a name is kept apart from how well the photo was read', () => {
  // extractTimetableFromImage drops a read that is 40% uncertain; names put right here must not cause that.
  const maths = readerRows({ MON: Array(4).fill('Maths ll\nW101'), TUE: Array(4).fill('Maths Ill\nW101'), WED: ['Physics W101 DBMS Lab', 'Unit B2'] });
  const doubted = maths.filter(r => !/Chemistry/.test(r.subject));
  assert.ok(doubted.length > 3 && doubted.every(r => r.filled && !r.isUncertain), JSON.stringify(doubted.map(r => [r.subject, r.isUncertain, r.filled])));
  assert.ok(readerRows({}, 60).some(r => r.isUncertain), 'a poorly read box still counts');
});
test('scraps and poorly read boxes say Check', () => {
  assert.ok(on(rowsOf({ MON: ['x7 -\nW101'] }), 'Mon', '09:00').every(r => r.isUncertain));
  assert.ok(rowsOf({}, 60).filter(r => r.type !== 'off').every(r => r.isUncertain));
});

console.log(`\n${passed} passed${failed ? `, ${failed} failed` : ''}`);
if (failed) process.exit(1);
