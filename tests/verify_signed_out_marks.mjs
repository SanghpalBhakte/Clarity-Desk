// A mark made while signed out, on a phone that last synced with an account, is
// saved as waiting for that account (cos_sync_waiting), so signing back in keeps
// and sends it instead of taking the account's older copy. The two-phone run is
// tests/semester-migration/live-switch.mjs L12 (emulator).
import assert from 'node:assert/strict';
import { loadApp } from './app-loader.mjs';
import { SAMPLE_DESK } from './sample-desk.mjs';

let count = 0;
const pass = (x) => console.log(++count, 'PASS', x);
const names = ['setAttendance', 'rememberSyncBase', 'deskCloudCopy', 'attendanceKeyFor', 'loadTimetable'];
const phone = (extra = {}) => {
  const a = loadApp(names, { store: { ...structuredClone(SAMPLE_DESK), ...extra } });
  a.eval("state.currentPage='none';renderPage=()=>{};currentUser=null");
  return a;
};
const mark = (a) => a.eval(`window.setAttendance('2026-11-04', attendanceKeyFor(loadTimetable()[1][0]), 'attended')`);

{
  const a = phone();
  a.rememberSyncBase('A', a.deskCloudCopy());
  mark(a);
  assert.deepEqual(JSON.parse(a.store.cos_sync_waiting || 'null'), { uid: 'A' });
  pass('signed out, last synced with account A: the mark waits for A');
}
{
  const a = phone();
  mark(a);
  assert.equal(a.store.cos_sync_waiting, undefined);
  pass('a phone that never synced: nothing waits (no account to keep in step)');
}
{
  const a = phone({ cos_sync_waiting: JSON.stringify({ uid: 'B' }) });
  a.rememberSyncBase('A', a.deskCloudCopy());
  mark(a);
  assert.deepEqual(JSON.parse(a.store.cos_sync_waiting), { uid: 'B' });
  pass('an earlier waiting change is left as it is');
}
console.log('DONE', count);
