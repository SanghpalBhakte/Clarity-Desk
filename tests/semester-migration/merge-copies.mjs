// Decision D2 (INTEGRATION-PLAN.md): two devices' offline edits combine when they
// touch different classes or dates; the same class, a timetable or any other field
// changed on both stays a conflict. Pure function, no emulator needed.
import assert from 'node:assert/strict';
import { loadApp } from '../app-loader.mjs';

const app = loadApp(['mergeSemesterCopies', 'semesterReviewItems', 'reviewPicks', 'semesterClashFields', 'reviewSides']);
const merge = app.mergeSemesterCopies;
const base = { attendance: { '2026-11-02': { DS: 'attended' } }, attendanceLive: {}, attendanceBaseline: {},
  markSubjects: {}, customTimetable: { 1: [{ subject: 'DS' }] }, profile: { batch: 'A2' }, customTasks: [{ id: 1 }] };
const edit = (f) => { const c = structuredClone(base); f(c); return c; };
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('PASS ' + name); };

ok('different classes on the same date combine', () => {
  const m = merge(base, edit(c => { c.attendance['2026-11-02'].DSL = 'attended'; }), edit(c => { c.attendance['2026-11-02'].OS = 'skipped'; }));
  assert.deepEqual(m.attendance['2026-11-02'], { DS: 'attended', DSL: 'attended', OS: 'skipped' });
});
ok('different dates combine', () => {
  const m = merge(base, edit(c => { c.attendance['2026-11-03'] = { DS: 'attended' }; }), edit(c => { c.attendance['2026-11-04'] = { DS: 'leave' }; }));
  assert.deepEqual(Object.keys(m.attendance).sort(), ['2026-11-02', '2026-11-03', '2026-11-04']);
});
ok('an unmark on one device and a new mark on the other both survive', () => {
  const m = merge(base, edit(c => { delete c.attendance['2026-11-02'].DS; }), edit(c => { c.attendance['2026-11-02'].OS = 'attended'; }));
  assert.deepEqual(m.attendance['2026-11-02'], { OS: 'attended' });
});
ok('the same class changed differently is a conflict', () => {
  assert.equal(merge(base, edit(c => { c.attendance['2026-11-02'].DS = 'skipped'; }), edit(c => { c.attendance['2026-11-02'].DS = 'leave'; })), null);
});
ok('the same change on both devices is not a conflict', () => {
  const m = merge(base, edit(c => { c.attendance['2026-11-02'].DS = 'skipped'; }), edit(c => { c.attendance['2026-11-02'].DS = 'skipped'; }));
  assert.equal(m.attendance['2026-11-02'].DS, 'skipped');
});
ok('a timetable changed on both devices is a conflict', () => {
  assert.equal(merge(base, edit(c => { c.customTimetable[2] = [{ subject: 'OS' }]; }), edit(c => { c.customTimetable[3] = [{ subject: 'CN' }]; })), null);
});
ok('a group changed on both devices is a conflict', () => {
  assert.equal(merge(base, edit(c => { c.profile.batch = 'A1'; }), edit(c => { c.profile.batch = 'A3'; })), null);
});
ok('a timetable change on one device and marks on the other combine', () => {
  const m = merge(base, edit(c => { c.customTimetable[2] = [{ subject: 'OS' }]; }), edit(c => { c.attendance['2026-11-02'].OS = 'attended'; }));
  assert.deepEqual(m.customTimetable[2], [{ subject: 'OS' }]);
  assert.equal(m.attendance['2026-11-02'].OS, 'attended');
});
ok('tasks changed on both devices go to their own record-by-record merge', () => {
  const theirs = edit(c => { c.customTasks.push({ id: 3 }); });
  assert.deepEqual(merge(base, edit(c => { c.customTasks.push({ id: 2 }); }), theirs).customTasks, theirs.customTasks);
});
ok('assignment statuses changed on both devices are a conflict', () => {
  const b2 = { ...base, assignmentStatuses: {} };
  assert.equal(merge(b2, { ...b2, assignmentStatuses: { a: 'done' } }, { ...b2, assignmentStatuses: { b: 'done' } }), null);
});
ok('the revision header is never merged', () => {
  const m = merge(base, { ...base, semesterHead: { revision: 'a' } }, { ...base, semesterHead: { revision: 'b' } });
  assert.equal(m.semesterHead, undefined);
});
// Review card ("Marked twice"): the student's pick settles the same class marked twice.
const same = [edit(c => { c.attendance['2026-11-02'].DS = 'skipped'; c.markSubjects = { '2026-11-02': { DS: { name: 'Mine' } } }; }),
  edit(c => { c.attendance['2026-11-02'].DS = 'leave'; c.markSubjects = { '2026-11-02': { DS: { name: 'Theirs' } } }; })];
const picked2 = (m, t, pick) => app.reviewPicks({ items: app.semesterReviewItems(base, m, t).map(i => ({ ...i, pick })) });
const picked = (pick) => app.reviewPicks({ items: app.semesterReviewItems(base, ...same).map(i => ({ ...i, pick })) });
ok('the class marked twice is listed with both answers', () => {
  assert.deepEqual(app.semesterReviewItems(base, ...same), [{ date: '2026-11-02', key: 'DS', mine: 'skipped', theirs: 'leave' }]);
});
ok('picking the other device keeps its mark and its subject', () => {
  const m = merge(base, ...same, picked('leave'));
  assert.equal(m.attendance['2026-11-02'].DS, 'leave');
  assert.equal(m.markSubjects['2026-11-02'].DS.name, 'Theirs');
});
ok('a third answer wins over both', () => {
  assert.equal(merge(base, ...same, picked('cancelled')).attendance['2026-11-02'].DS, 'cancelled');
});
ok('a pick made for other answers does not apply', () => {
  const stale = app.reviewPicks({ items: [{ date: '2026-11-02', key: 'DS', mine: 'attended', theirs: 'leave', pick: 'leave' }] });
  assert.equal(merge(base, ...same, stale), null);
});
ok('a pick never settles a timetable changed on both devices', () => {
  const m2 = edit(c => { c.attendance['2026-11-02'].DS = 'skipped'; c.customTimetable[2] = [{ subject: 'OS' }]; });
  const t2 = edit(c => { c.attendance['2026-11-02'].DS = 'leave'; c.customTimetable[3] = [{ subject: 'CN' }]; });
  assert.equal(merge(base, m2, t2, picked('leave')), null);
});
// G1: a field changed on both devices waits for one choice: this device's version or the other's.
ok('a timetable changed on both devices is listed as a field to choose', () => {
  const m2 = edit(c => { c.customTimetable[2] = [{ subject: 'OS' }]; c.attendance['2026-11-02'].OS = 'attended'; });
  const t2 = edit(c => { c.customTimetable[3] = [{ subject: 'CN' }]; });
  assert.deepEqual(app.semesterClashFields(base, m2, t2, null), ['customTimetable']);
});
ok('choosing the other device keeps its timetable and this device\'s marks', () => {
  const m2 = edit(c => { c.customTimetable[2] = [{ subject: 'OS' }]; c.attendance['2026-11-02'].OS = 'attended'; });
  const t2 = edit(c => { c.customTimetable[3] = [{ subject: 'CN' }]; c.profile.batch = 'B1'; });
  const r = merge(base, m2, t2, null, app.reviewSides({ fields: [{ field: 'customTimetable', pick: 'theirs' }] }));
  assert.deepEqual(r.customTimetable, t2.customTimetable);
  assert.equal(r.attendance['2026-11-02'].OS, 'attended');
  assert.equal(r.profile.batch, 'B1');
});
ok('choosing this device keeps its timetable', () => {
  const m2 = edit(c => { c.customTimetable[2] = [{ subject: 'OS' }]; });
  const t2 = edit(c => { c.customTimetable[3] = [{ subject: 'CN' }]; });
  assert.deepEqual(merge(base, m2, t2, null, app.reviewSides({ fields: [{ field: 'customTimetable', pick: 'mine' }] })).customTimetable, m2.customTimetable);
});
ok('a count choice applies only to the subject changed on both; other subjects combine', () => {
  const m2 = edit(c => { c.attendanceBaseline = { DS: { present: 5 }, OS: { present: 3 } }; });
  const t2 = edit(c => { c.attendanceBaseline = { DS: { present: 7 }, CN: { present: 2 } }; });
  assert.deepEqual(app.semesterClashFields(base, m2, t2, null), ['attendanceBaseline']);
  const r = merge(base, m2, t2, null, app.reviewSides({ fields: [{ field: 'attendanceBaseline', pick: 'theirs' }] }));
  assert.deepEqual(r.attendanceBaseline, { DS: { present: 7 }, OS: { present: 3 }, CN: { present: 2 } });
});
ok('a choice that is not mine or theirs is ignored', () => {
  const m2 = edit(c => { c.profile.batch = 'B1'; }), t2 = edit(c => { c.profile.batch = 'B2'; });
  assert.equal(merge(base, m2, t2, null, app.reviewSides({ fields: [{ field: 'profile', pick: 'both' }] })), null);
});
ok('marks picked and a field chosen settle together', () => {
  const m2 = edit(c => { c.attendance['2026-11-02'].DS = 'skipped'; c.customTimetable[2] = [{ subject: 'OS' }]; });
  const t2 = edit(c => { c.attendance['2026-11-02'].DS = 'leave'; c.customTimetable[3] = [{ subject: 'CN' }]; });
  const r = merge(base, m2, t2, picked2(m2, t2, 'leave'), app.reviewSides({ fields: [{ field: 'customTimetable', pick: 'mine' }] }));
  assert.equal(r.attendance['2026-11-02'].DS, 'leave');
  assert.deepEqual(r.customTimetable, m2.customTimetable);
});
console.log(`${n}/22 merge checks passed`);
