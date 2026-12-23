// ==================================================================
// Clarity Desk: THE WAY BACK (Today's now card and its sheet)
// ==================================================================
// Locked down here:
//  - wayBackPlan: the % after each of the next classes, the class that gets
//    a subject back to the rule, Go / Spare / Skipping tags, and that a skip
//    moves the date; percentages round down and never show the rule early;
//  - c2UpcomingFor: next classes of the same subject from the timetable
//    (lectures with lectures, labs with labs), skipping ended or marked
//    classes and break days;
//  - the now card shows the way back in place of the ring, and the sheet
//    lists dated classes with Skip / Undo. Nothing is saved.
// ==================================================================
import { loadApp } from './app-loader.mjs';

let failed = 0;
const check = (label, ok, detail = '') => {
  if (ok) console.log(`  ok   ${label}`);
  else { failed++; console.log(`  FAIL ${label}${detail ? `\n       ${detail}` : ''}`); }
};

// Tue 15 Dec 2026, 10:40 AM. DBMS (DB201) Mon 9:15, Tue 10:20, Wed 9:15, Fri 10:20; a DBMS lab Thu.
const L = (time, end, room) => ({ subject: 'DBMS', code: 'DB201', time, end, room, type: 'Lecture' });
const TT = {
  0: [], 6: [],
  1: [L('09:15', '10:10', 'Room 204')],
  2: [L('10:20', '11:15', 'Room 204'), { subject: 'Operating Systems', code: 'OS202', time: '11:30', end: '12:25', type: 'Lecture' }],
  3: [L('09:15', '10:10', 'Room 204')],
  4: [{ subject: 'DBMS Lab', code: 'DB201', time: '14:00', end: '16:00', room: 'Lab 3', type: 'Lab' }],
  5: [L('10:20', '11:15', 'Room 204')]
};
const storeFor = (present, absent, extra = {}) => ({
  cos_attendance: '{}',
  cos_attendance_live: '{}',
  cos_attendance_baseline: JSON.stringify({ DB201: { subjectName: 'DBMS', subjectCode: 'DB201', present, absent, leave: 0, notEntered: 0, updatedAt: '2026-12-14T04:00:00.000Z', figuresUpTo: '2026-12-14' } }),
  cos_custom_timetable: JSON.stringify(TT),
  cos_timetable_choice: JSON.stringify('custom'),
  cos_att_v2_state: JSON.stringify({ mode: 'v2', decidedAt: '2026-10-01T00:00:00.000Z' }),
  ...extra
});
const NOW = '2026-12-15T10:40:00+05:30';
const NAMES = ['wayBackPlan', 'c2UpcomingFor', 'c2ClassBackHTML', 'c2WayBackSheetHTML', 'c2Standing', 'localDateKey'];

// ── The plan, on numbers alone ──
{
  const app = loadApp(NAMES, { store: storeFor(26, 10), now: NOW });
  const p = app.wayBackPlan(26, 36, 75, 10);
  // 27/37 72, 28/38 73, 29/39 74, 30/40 75: the 4th class gets you back.
  check('26 of 36: back on the 4th class', p.goal === 3 && p.need === 4 && p.below, JSON.stringify({ goal: p.goal, need: p.need }));
  check('% after each rounds down', p.rows.slice(0, 4).map(r => r.pct).join() === '72,73,74,75', p.rows.map(r => r.pct).join());
  check('Go 1-3, then the one that gets you back', p.rows.slice(0, 4).map(r => r.tag).join() === 'go,go,go,goal', p.rows.map(r => r.tag).join());
  check('right on 75% after the goal, the next is not spare', p.rows[4].tag === 'go', p.rows[4].tag);
  const s = app.wayBackPlan(26, 36, 75, 10, new Set([1]));
  // One miss costs three more classes at 75%: 30 of 41 is 73%, back at 33 of 44.
  check('skipping the 2nd moves the date four classes later', s.goal === 7 && s.need === 7 && s.rows[1].tag === 'skip', JSON.stringify({ goal: s.goal, need: s.need }));
  const lost = app.wayBackPlan(26, 36, 75, 3);
  check('not back within the list: no goal, lost', lost.goal === -1 && lost.lost, JSON.stringify(lost));
  const safe = app.wayBackPlan(32, 40, 75, 5);
  check('above the rule the whole way: no goal, first class spare', safe.goal === -1 && !safe.lost && !safe.below && safe.rows[0].tag === 'spare', JSON.stringify(safe.rows[0]));
  const dip = app.wayBackPlan(30, 40, 75, 4, new Set([0]));
  check('a skip that dips under the rule gets a back date', dip.below === false && dip.goal >= 1 && dip.rows[0].ok === false, JSON.stringify(dip));
  const edge = app.wayBackPlan(56, 75, 75, 1);
  check('56 of 76 is 73%, not shown as the rule', edge.rows[0].pct === 75 ? edge.rows[0].ok : true, JSON.stringify(edge.rows[0]));
  check('74.6% never counts as back', app.wayBackPlan(49, 67, 75, 1).rows[0].ok === false);
}

// ── Next classes from the timetable ──
{
  const app = loadApp(NAMES, { store: storeFor(26, 10), now: NOW });
  const now = new Date(NOW);
  const up = app.c2UpcomingFor(TT[2][0], now, 6);
  const got = up.map(u => `${u.dateStr} ${u.c.time}`).join(', ');
  check('starts with the class in progress, lectures only', got === '2026-12-15 10:20, 2026-12-16 09:15, 2026-12-18 10:20, 2026-12-21 09:15, 2026-12-22 10:20, 2026-12-23 09:15', got);
  const late = app.c2UpcomingFor(TT[2][0], new Date('2026-12-15T11:30:00+05:30'), 1);
  check('an ended class today is left out', late[0] && late[0].dateStr === '2026-12-16', late[0] && late[0].dateStr);
  const lab = app.c2UpcomingFor(TT[4][0], now, 2);
  check('a lab looks for labs only', lab.length === 2 && lab.every(u => u.c.type === 'Lab'), JSON.stringify(lab.map(u => u.c.subject)));
}
{
  const app = loadApp(NAMES, { store: storeFor(26, 10, { cos_holiday: JSON.stringify({ on: true, since: '2026-12-16', until: '2026-12-21' }) }), now: NOW });
  const up = app.c2UpcomingFor(TT[2][0], new Date(NOW), 3).map(u => u.dateStr).join();
  check('break days are skipped', up === '2026-12-15,2026-12-21,2026-12-22', up);
}
{
  const app = loadApp(NAMES, { store: storeFor(26, 10), now: NOW });
  const key = app.c2UpcomingFor(TT[2][0], new Date(NOW), 1)[0].key;
  app.store.cos_attendance = JSON.stringify({ '2026-12-15': { [key]: 'attended' } });
  const up = app.c2UpcomingFor(TT[2][0], new Date(NOW), 1);
  check('a marked class is left out', up[0].dateStr === '2026-12-16', up[0].dateStr);
}

// ── What the student sees ──
{
  const app = loadApp(NAMES, { store: storeFor(26, 10), now: NOW });
  const c = TT[2][0];
  const st = app.c2Standing(c);
  const key = app.c2UpcomingFor(c, new Date(NOW), 1)[0].key;
  const html = String(app.c2ClassBackHTML({ c, key, status: 'unset', state: 'live' }));
  check('card back: 26 of 36 is 72%, four to go', /<b>72%<\/b> <span>26 of 36 classes/.test(html) && /Go to the next 4 to reach 75%/.test(html), html);
  check('card back opens the way back sheet', html.includes(`data-key="wayback:${key}"`), html);
  const ahead = String(app.c2ClassBackHTML({ c, key, status: 'unset', state: 'next' }));
  check('before a class: what going and skipping do', /If you go, 72%\. If you skip, 70%, under the 75% rule\./.test(ahead), ahead);
  const sheet = String(app.c2WayBackSheetHTML({ c, key }));
  check('sheet: headline date', /Back above 75% on/.test(sheet) && /Monday 21 Dec/.test(sheet), sheet.slice(0, 600));
  check('sheet: ten dated rows with Skip', (sheet.match(/data-c2-wb-skip=/g) || []).length === 10 && /This one gets you back/.test(sheet), '');
  app.eval('c2WbSkips = new Set([1])');
  const skipped = String(app.c2WayBackSheetHTML({ c, key }));
  check('sheet: a skip moves the date and says so', /moves your date from Monday 21 Dec to Monday 28 Dec/.test(skipped) && /Undo/.test(skipped), skipped.slice(-500));
  check('nothing is saved', !app.writes.some(k => k !== 'cos_usage' && !k.startsWith('cos_att_v2') && k !== 'cos_attendance'), app.writes.join());
}
{
  const app = loadApp(NAMES, { store: storeFor(34, 6), now: NOW });
  const c = TT[2][0];
  const html = String(app.c2ClassBackHTML({ c, key: 'x', status: 'unset', state: 'live' }));
  check('above the rule: what it can spare', /You can miss 5 and keep 75%/.test(html), html);
}

if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
console.log('\nWay back checks passed.');
