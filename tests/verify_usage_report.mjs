// ==================================================================
// Clarity Desk: THE USAGE REPORT (npm run usage, scripts/usage-report.mjs)
// ==================================================================
// Runs on made-up GoatCounter replies: no network, no key.
//  - random endings are dropped and rows added up; older counts without them still
//    count, and a link tag that also has 4 letters (reel) is kept;
//  - every event the report reads is one the app can send;
//  - long lists are read in pages, and nothing is asked for when nothing matches;
//  - few students give "9 of 25", never a percentage;
//  - the key is never printed, and without one the steps to get it are.
// ==================================================================
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { splitPath, collect, summarise, render, dayRange, EVENTS_READ, appLists } from '../scripts/usage-report.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
let fails = 0;
const check = (name, fn) => {
  let r; try { r = fn(); } catch (e) { r = e.stack; }
  console.log(`${r === true ? 'ok  ' : 'FAIL'} ${name}${r === true ? '' : `: ${r}`}`);
  if (r !== true) fails++;
};
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b) ? true : `got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`;

const lists = appLists(fs.readFileSync(`${ROOT}/app.js`, 'utf8'));
const rows = (o) => Object.entries(o).map(([p, count]) => ({ path: p, count }));
const RANGE = { from: '2026-12-01', to: '2026-12-28', today: '2026-12-28' };
const report = (o, range = RANGE, known) => render(summarise(rows(o), lists, known), range);
const line = (text, start) => text.split('\n').find(l => l.startsWith(start)) || '';

check('Every event the report reads is one the app sends', () => eq(EVENTS_READ.filter(n => n !== 'app_crash' && !lists.events.includes(n)), []));

check('A random ending is dropped; a link tag, an old path and other events are left alone', () => eq(
  ['first_open/new/a1b2', 'first_open/new/reel/a1b2', 'first_open/new/reel', 'first_open/new', 'day2_return/shorts/zz9z', 'day2_return/reel', 'welcome_choice/look', 'week_active/link/w1/0000'].map(p => { const s = splitPath(p, lists); return [s.name, ...s.parts, s.ref].join('|'); }),
  ['first_open|new|', 'first_open|new|reel', 'first_open|new|reel', 'first_open|new|', 'day2_return|shorts', 'day2_return|reel', 'welcome_choice|look|', 'week_active|link|w1|']));

check('Old and new rows add up, by link and in all', () => {
  const s = summarise(rows({ 'first_open/new': 3, 'first_open/new/a1b2': 1, 'first_open/new/reel/c3d4': 1, 'first_open/existing/e5f6': 9, 'first_open/home_screen/g7h8': 2, 'first_class_saved/reel': 1, 'first_class_saved/i9j0': 2 }), lists);
  return eq(['first_open', 'first_class_saved'].map(n => ['all', 'reel', ''].map(c => s.steps[n][c])), [[5, 1, 4], [3, 1, 2]]);
});

check('Few students: "of", no percentages, and a line that says so', () => {
  const t = report({ 'first_open/new': 25, first_class_saved: 9 });
  return /9 of 25/.test(line(t, 'Saved a timetable')) && !/\d%/.test(t.replace(/goal \d+%/g, '')) && /too few/i.test(t) ? true : t;
});

check('From 30 students there are percentages beside the goals', () => {
  const t = report({ 'first_open/new': 40, first_class_saved: 14, day2_return: 9 });
  return /14 \(35%\).*goal 35%/.test(line(t, 'Saved a timetable')) && /9 \(23%\).*goal 25%/.test(line(t, 'Came back on a later day')) && !/too few/i.test(t) ? true : t;
});

check('Links that brought someone get a column, others do not', () => {
  const head = report({ 'first_open/new/reel/a1b2': 2, 'first_open/new/c3d4': 1 }).split('\n').find(l => /\ball\b/.test(l));
  return /reel/.test(head) && /no link/.test(head) && !/shorts|linkedin/.test(head) ? true : head;
});

check('A step that cannot have happened yet, or was never counted, is a dash and not a zero', () => {
  const t = report({ 'first_open/new': 5, first_class_saved: 1 }, { from: '2026-12-24', to: '2026-12-28', today: '2026-12-28' }, new Set(['first_open', 'first_class_saved', 'week4_return', 'day7_return']));
  return /too early/.test(line(t, 'Still here in week 4')) && /too early/.test(line(t, 'Came back after a week')) && /not counted yet/.test(line(t, 'Started setup')) ? true : t;
});

check('Returns by students who started before the period are shown as that, never hidden or set against new students', () => {
  const t = report({ 'first_open/new': 5, 'week4_return/a1b2': 1, 'week4_return/reel/c3d4': 2 });
  const w = line(t, 'Still here in week 4');
  return /\b3\b.*started before 2026-12-01/.test(w) && !/of 5|too early/.test(w) ? true : t;
});

check('Scans, log ins and crashes are added up', () => {
  const t = report({ 'first_open/new': 5, scan_started: 4, 'scan_review_shown/under10s': 1, 'scan_review_shown/under30s': 2, 'scan_failed/over60s': 1, 'welcome_choice/login': 2, 'app_crash/v372/dashboard/app-min/10-20': 3 });
  return /started 4 → review shown 3 → failed 1/.test(t) && /Log in chosen: 2/.test(t) && /Crashes: 3/.test(t) && /app_crash\/v372\/dashboard/.test(t) ? true : t;
});

check('No counts at all still prints a report', () => /Opened the app first time/.test(report({})) ? true : 'no report');

check('Days: the last 28 with today, or from and to; anything else is refused', () => {
  const now = new Date('2026-12-28T20:00:00Z');   // already the 29th in India
  const bad = [['--from', '2026-13-40'], ['--from', '2026-12-20', '--to', '2026-12-01'], ['--days', '0'], ['--days', 'x'], ['--day', '7']].filter(a => { try { dayRange(a, now); return true; } catch { return false; } });
  return bad.length ? `accepted ${bad.join(' | ')}` : eq([dayRange([], now), dayRange(['--days', '7'], now), dayRange(['--from', '2026-12-14', '--to', '2026-12-28'], now)].map(r => `${r.from} ${r.to} ${r.today}`),
    ['2026-12-02 2026-12-29 2026-12-29', '2026-12-23 2026-12-29 2026-12-29', '2026-12-14 2026-12-28 2026-12-29']);
});

// ── Reading GoatCounter, with a made-up one ──────────────────
const site = (paths) => {
  const asked = [];
  const get = async (url) => {
    asked.push(url);
    const q = new URL(url, 'https://x.example').searchParams;
    if (url.startsWith('/api/v0/paths')) {
      const rest = paths.filter(p => p.id > Number(q.get('after') || 0));
      return { paths: rest.slice(0, 200), more: rest.length > 200 };
    }
    const ids = q.get('include_paths').split(',').map(Number);
    if (ids.length > 100 || Number(q.get('limit')) !== 100) throw new Error(`asked for ${ids.length}`);
    return { hits: paths.filter(p => ids.includes(p.id)).map(p => ({ path: p.path, path_id: p.id, count: 1 })), more: false };
  };
  return { asked, get };
};
const many = Array.from({ length: 450 }, (_, i) => ({ id: i + 1, path: `first_open/new/${String(i).padStart(4, '0')}`, event: true }));
const big = site([...many, { id: 900, path: 'bunk_calc_used/miss', event: true }, { id: 901, path: '/first_open', event: false }]);
const got = await collect(big.get, RANGE);
check('450 rows are read in pages of 200 and 100, and all are counted', () => eq(
  [got.hits.length, summarise(got.hits, lists, got.known).steps.first_open.all, big.asked.filter(u => u.includes('/paths')).length, big.asked.filter(u => u.includes('/stats/hits')).length], [450, 450, 3, 5]));
check('Each day starts and ends at midnight in India, to the hour GoatCounter allows', () => {
  const q = new URL(big.asked.at(-1), 'https://x.example').searchParams;
  return eq([q.get('start'), q.get('end')], ['2026-11-30T18:00:00Z', '2026-12-28T17:59:59Z']);
});
const none = site([{ id: 1, path: 'bunk_calc_used/miss', event: true }]);
const empty = await collect(none.get, RANGE);
check('Nothing of ours there: no count is asked for (an empty list would mean everything)', () => eq([empty.hits.length, none.asked.length], [0, 1]));

// ── The command itself ───────────────────────────────────────
const run = (env) => spawnSync(process.execPath, [`${ROOT}/scripts/usage-report.mjs`, '--day', '7'], { encoding: 'utf8', env: { PATH: process.env.PATH, ...env } });
check('A wrong option stops before any network, without printing the key', () => {
  const r = run({ GOATCOUNTER_TOKEN: 'secret-key-1' });
  return r.status === 1 && /--day\b/.test(r.stderr) && !/secret-key-1/.test(r.stdout + r.stderr) ? true : `${r.status} ${r.stdout} ${r.stderr}`;
});
check('Without a key it explains how to get one', () => {
  const r = spawnSync(process.execPath, [`${ROOT}/scripts/usage-report.mjs`], { encoding: 'utf8', env: { PATH: process.env.PATH, GOATCOUNTER_TOKEN: '' } });
  return r.status === 1 && /goatcounter\.com/.test(r.stderr) && /Read statistics/i.test(r.stderr) && /\.env/.test(r.stderr) ? true : `${r.status} ${r.stdout} ${r.stderr}`;
});

console.log(fails ? `\n${fails} FAILED` : '\nUsage report: all passed');
process.exit(fails ? 1 : 0);
