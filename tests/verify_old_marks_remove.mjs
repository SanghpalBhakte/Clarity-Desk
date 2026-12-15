// Settings › old marks (marks matched to no subject): folded line, Remove
// for good with Undo, and Hide on this device until a new old mark appears.
import assert from 'node:assert/strict';
import { loadApp } from './app-loader.mjs';
import { SAMPLE_DESK } from './sample-desk.mjs';

const OLD = { '2026-10-27': { PHY_0900: 'attended', CHEM_1100: 'skipped' }, '2026-10-29': { PHY_0900: 'attended' } };
const names = ['listUnmatchedAttendanceMarks', 'attUnmatchedMarksHTML', 'removeOldMarks', 'restoreOldMarks',
  'getOverallAttendance', 'oldMarksHidden', 'computeSyncDeletePaths'];
let count = 0;
const pass = (x) => console.log(++count, 'PASS', x);
const make = (extra = {}) => {
  const att = { ...JSON.parse(SAMPLE_DESK.cos_attendance || '{}'), ...structuredClone(OLD) };
  const a = loadApp(names, { store: { ...structuredClone(SAMPLE_DESK), cos_attendance: JSON.stringify(att), ...extra } });
  a.eval("state.currentPage='none';renderPage=()=>{};currentUser=null;appConfirm=(m,l,yes)=>yes();window.__toasts=[];showToast=(m,t,o)=>{window.__toasts.push({m,o})}");
  return a;
};
const att = (a) => JSON.parse(a.store.cos_attendance);
const undo = (a) => a.eval('window.__toasts.at(-1).o.action.fn()');

{
  const a = make();
  assert.equal(a.listUnmatchedAttendanceMarks().length, 3);
  const html = a.attUnmatchedMarksHTML();
  assert.match(html, /<details[^>]*>\s*<summary[^>]*>3 old marks aren't counted · Review<\/summary>/);
  assert.ok(!/<details[^>]* open/.test(html), 'closed by default');
  assert.match(html, /Remove all 3/); assert.match(html, /Hide from Settings/);
  pass('folded to one line, closed, with Remove all 3 and Hide');
}
{
  const a = make(), before = a.getOverallAttendance(), other = structuredClone(att(a));
  a.eval('window.removeUnmatchedMarks()');
  assert.equal(a.listUnmatchedAttendanceMarks().length, 0);
  assert.ok(!('2026-10-27' in att(a)) && !('2026-10-29' in att(a)), 'emptied days are dropped');
  delete other['2026-10-27']; delete other['2026-10-29'];
  assert.deepEqual(att(a), other, 'nothing else touched');
  assert.deepEqual(a.getOverallAttendance(), before, 'counts unchanged');
  assert.equal(a.attUnmatchedMarksHTML(), '', 'the section is gone');
  pass('Remove deletes only the old marks; counts unchanged; section gone');
  undo(a);
  assert.equal(a.listUnmatchedAttendanceMarks().length, 3);
  pass('Undo brings all three back');
}
{
  const a = make();
  a.eval('window.removeUnmatchedMarks()');
  const d = att(a); d['2026-10-27'] = { PHY_0900: 'skipped' }; a.store.cos_attendance = JSON.stringify(d);
  undo(a);
  assert.equal(att(a)['2026-10-27'].PHY_0900, 'skipped', 'a mark made since is kept');
  assert.equal(att(a)['2026-10-27'].CHEM_1100, 'skipped');
  pass('Undo never overwrites a mark made since');
}
{
  const a = make();
  a.eval('window.hideUnmatchedMarks()');
  assert.equal(a.attUnmatchedMarksHTML(), '');
  assert.equal(a.listUnmatchedAttendanceMarks().length, 3, 'marks are kept');
  pass('Hide: the line is gone, the marks stay');
  const d = att(a); d['2026-10-30'] = { BIO_1000: 'attended' }; a.store.cos_attendance = JSON.stringify(d);
  assert.match(a.attUnmatchedMarksHTML(), /4 old marks/);
  pass('a new old mark brings the line back');
  a.eval('window.hideUnmatchedMarks()'); undo(a);
  assert.match(a.attUnmatchedMarksHTML(), /4 old marks/);
  pass('Undo of Hide shows it again');
}
{
  const a = make();
  a.eval("window.cdOldMarksOpen=true");
  assert.match(a.attUnmatchedMarksHTML(), /<details open/);
  pass('stays open across a redraw once opened');
}
{
  globalThis.CD_SEMESTER_LOCAL = true;
  const a = make();
  a.eval('window.__q=0;enqueueSemester=()=>{window.__q++}');
  a.eval('window.removeUnmatchedMarks()');
  assert.ok(a.eval('window.__q') > 0, 'sent through the semester queue');
  delete globalThis.CD_SEMESTER_LOCAL;
  pass('with the semester flow on, Remove goes through the semester queue');
}
{
  const a = loadApp(names, { store: { ...structuredClone(SAMPLE_DESK), cos_attendance: JSON.stringify(structuredClone(OLD)) } });
  a.eval("state.currentPage='none';renderPage=()=>{};currentUser=null");
  const prev = { attendance: structuredClone(OLD), attendanceBaseline: {}, attendanceLive: {} };
  a.removeOldMarks(a.listUnmatchedAttendanceMarks());
  assert.deepEqual(JSON.parse(a.store.cos_attendance), {});
  assert.equal(a.eval('attendanceEmptiedByUndo'), true);
  const paths = a.computeSyncDeletePaths(prev, { attendance: {}, attendanceBaseline: {}, attendanceLive: {} }, true);
  assert.ok(paths.length >= 2, `deletes sent: ${JSON.stringify(paths)}`);
  pass('removing the only marks still sends their deletes to the account');
}
{
  // Old sync: another phone's unsent copy can bring removed marks back; on this phone they stay out of Settings.
  const a = make();
  a.eval('window.removeUnmatchedMarks()');
  const d = att(a); Object.assign(d, structuredClone(OLD)); a.store.cos_attendance = JSON.stringify(d);
  assert.equal(a.attUnmatchedMarksHTML(), '');
  pass('removed marks that come back from another phone stay out of Settings here');
  const d2 = att(a); d2['2026-10-30'] = { BIO_1000: 'attended' }; a.store.cos_attendance = JSON.stringify(d2);
  assert.match(a.attUnmatchedMarksHTML(), /4 old marks/);
  pass('a genuinely new old mark still shows the line');
}
{
  const a = make();
  a.eval('window.removeUnmatchedMarks()'); undo(a);
  assert.match(a.attUnmatchedMarksHTML(), /3 old marks/);
  pass('Undo of Remove shows the line again');
}
console.log('DONE', count);
