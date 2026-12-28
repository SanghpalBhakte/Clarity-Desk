// ==================================================================
// Clarity Desk: where do new students stop?   npm run usage
// ==================================================================
// Reads the anonymous usage counts from GoatCounter (free, read-only) and prints
// them as steps: opened, started setup, saved a timetable, came back. GoatCounter
// itself only lists separate counts. The numbers stay in this terminal: the repo is
// public, so don't paste them into issues or commits.
//
//   npm run usage                                      the last 28 days
//   npm run usage -- --days 7
//   npm run usage -- --from 2026-12-14 --to 2026-12-28
//
// Needs GOATCOUNTER_TOKEN in .env (git-ignored, never deployed); without it, this
// prints how to get one. Event names, link tags and the site code are read from app.js.
// Tested by tests/verify_usage_report.mjs.
// ==================================================================
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FEW = 30;   // below this many new students a percentage says nothing
const DAY = 86400000;

// [event, label, goal in %, days before it can have happened]
const FUNNEL = [
  ['first_open', 'Opened the app first time'],
  ['setup_started', 'Started setup'],
  ['first_class_saved', 'Saved a timetable', 35],
  ['day2_return', 'Came back on a later day', 25, 1],
  ['day7_return', 'Came back after a week', 0, 7],
  ['week4_return', 'Still here in week 4', 0, 28],
];
const ALSO = [
  ['first_mark_saved', 'Marked a class'],
  ['first_task_saved', 'Saved a task'],
  ['reminders_on', 'Turned reminders on'],
  ['app_installed', 'Opened from home screen'],
];
const STEPS = [...FUNNEL, ...ALSO];
export const EVENTS_READ = [...STEPS.map(s => s[0]), 'scan_started', 'scan_review_shown', 'scan_failed', 'welcome_choice', 'app_crash'];

// The lists the app itself uses, so the two cannot drift apart.
export function appLists(src) {
  const list = (name) => {
    const m = src.match(new RegExp(`const ${name} = \\[([^\\]]*)\\]`));
    if (!m) throw new Error(`${name} not found in app.js`);
    return [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]);
  };
  return { events: list('USAGE_EVENTS'), split: list('USAGE_SPLIT'), refs: list('USAGE_REFS'), code: src.match(/const GOATCOUNTER_CODE = '([^']*)'/)[1] };
}

// 'first_open/new/reel/a1b2' -> { name: 'first_open', parts: ['new'], ref: 'reel' }.
// The 4 random characters keep classmates apart; "reel" is also 4 letters, but a link tag.
export function splitPath(p, { split, refs }) {
  const [name, ...parts] = p.split('/');
  if (split.includes(name) && /^[a-z0-9]{4}$/.test(parts.at(-1) || '') && !refs.includes(parts.at(-1))) parts.pop();
  const ref = refs.includes(parts.at(-1)) ? parts.pop() : '';
  return { name, parts, ref };
}

export function summarise(hits, lists, known = null) {
  const steps = Object.fromEntries(STEPS.map(([name]) => [name, { all: 0 }]));
  const totals = { scan_started: 0, scan_review_shown: 0, scan_failed: 0, login: 0, crashes: 0 };
  const crashes = [];
  for (const { path: p, count } of hits) {
    const { name, parts, ref } = splitPath(p, lists);
    if (name === 'app_crash') { totals.crashes += count; crashes.push({ path: p, count }); }
    else if (name === 'welcome_choice') { if (parts[0] === 'login') totals.login += count; }
    else if (name in totals) totals[name] += count;
    else if (steps[name] && (name !== 'first_open' || parts[0] === 'new')) {
      steps[name].all += count;
      steps[name][ref] = (steps[name][ref] || 0) + count;
    }
  }
  const refs = lists.refs.filter(r => STEPS.some(([name]) => steps[name][r]));
  return { steps, totals, crashes: crashes.sort((a, b) => b.count - a.count), refs, known };
}

export function render(s, { from, to, today }) {
  const cols = s.refs.length ? ['all', ...s.refs, ''] : ['all'];
  const opened = s.steps.first_open;
  const age = (Date.parse(today) - Date.parse(from)) / DAY;
  const cell = (name, col) => {
    const n = s.steps[name][col] || 0, of = opened[col] || 0;
    if (name === 'first_open' || !of) return String(n);
    return of < FEW ? `${n} of ${of}` : `${n} (${Math.round(n / of * 100)}%)`;
  };
  const row = ([name, label, goal, after = 0]) => {
    // In a period shorter than the wait, anyone counted here first opened the app before it.
    const n = s.steps[name].all;
    const why = s.known && !s.known.has(name) ? '-  not counted yet' : age >= after ? '' : n ? `${n}  (started before ${from})` : '-  too early';
    const cells = why ? [why] : cols.map(c => cell(name, c).padEnd(12));
    return `${label.padEnd(27)}${cells.join('')}${goal && !why ? `goal ${goal}%` : ''}`.trimEnd();
  };
  const t = s.totals;
  const out = [
    `New students, ${from} to ${to}`, '',
    `${''.padEnd(27)}${cols.map(c => (c || 'no link').padEnd(12)).join('')}`.trimEnd(),
    ...FUNNEL.map(row), '', 'Also, once per student:', ...ALSO.map(row), '',
    `Photo scans, everyone: started ${t.scan_started} → review shown ${t.scan_review_shown} → failed ${t.scan_failed}`,
    `Log in chosen: ${t.login} (may be current students on a new phone)`,
    `Crashes: ${t.crashes}`, ...s.crashes.slice(0, 3).map(c => `  ${c.count} × ${c.path}`), '',
  ];
  if (opened.all < FEW) out.push(`Fewer than ${FEW} new students: too few to judge a rate. Read it as where these few stopped.`);
  if (s.refs.some(r => (s.steps.first_class_saved[r] || 0) > (opened[r] || 0))) out.push('Older first opens did not say which link brought them, so a link can show more saved than opened.');
  out.push('Totals for these days, not the same students followed through. Ad blockers and the off switch in Settings hide some.');
  return out.join('\n');
}

// The days to read, as dates in India.
export function dayRange(args, now = new Date()) {
  const opt = {};
  for (let i = 0; i < args.length; i += 2) {
    if (!['--days', '--from', '--to'].includes(args[i])) throw new Error(`Unknown option ${args[i]}. Use --days 28, or --from 2026-12-14 --to 2026-12-28.`);
    opt[args[i].slice(2)] = args[i + 1];
  }
  const key = (ms) => new Date(ms).toISOString().slice(0, 10);
  const day = (name, v) => { const ms = Date.parse(v); if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '') || Number.isNaN(ms) || key(ms) !== v) throw new Error(`--${name} needs a date like 2026-12-14.`); return v; };
  const today = key(now.getTime() + 5.5 * 3600000);
  const to = 'to' in opt ? day('to', opt.to) : today;
  if ('days' in opt && !/^[1-9]\d{0,3}$/.test(opt.days || '')) throw new Error('--days needs a whole number, like 28.');
  const from = 'from' in opt ? day('from', opt.from) : key(Date.parse(to) - (Number(opt.days || 28) - 1) * DAY);
  if (from > to) throw new Error('--from is after --to.');
  return { from, to, today };
}

// Reads our events only: the list of paths first, then their counts, 100 at a time.
// Never ask with an empty list: GoatCounter reads that as "everything".
export async function collect(get, { from, to }) {
  const wanted = [], known = new Set();
  for (let after = 0, more = true; more;) {
    const page = await get(`/api/v0/paths?limit=200&after=${after}`);
    for (const p of page.paths) {
      const name = p.path.split('/')[0];
      if (!p.event || !EVENTS_READ.includes(name)) continue;
      known.add(name); wanted.push(p.id);
    }
    more = page.more && page.paths.length > 0;
    after = page.paths.at(-1)?.id;
  }
  // Midnight in India is 18:30 UTC; GoatCounter counts by the hour, so days run 23:30 to 23:30.
  const start = `${new Date(Date.parse(from) - DAY).toISOString().slice(0, 10)}T18:00:00Z`;
  const hits = [];
  for (let i = 0; i < wanted.length; i += 100) {
    const page = await get(`/api/v0/stats/hits?limit=100&start=${start}&end=${to}T17:59:59Z&include_paths=${wanted.slice(i, i + 100).join(',')}`);
    hits.push(...page.hits);
  }
  return { hits, known };
}

function reader(code, token) {
  return async function get(url) {
    for (let tries = 0; ; tries++) {
      await new Promise(done => setTimeout(done, 300));   // GoatCounter allows 4 a second
      const res = await fetch(`https://${code}.goatcounter.com${url}`, { redirect: 'error', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } });
      if (res.ok) return res.json();
      if (res.status === 429 && tries < 5) { await new Promise(done => setTimeout(done, 2000)); continue; }
      if (res.status === 401 || res.status === 403) throw new Error(`GoatCounter refused the key (${res.status}). It needs the "Read statistics" permission.\n\n${keyHelp(code)}`);
      throw new Error(`GoatCounter answered ${res.status}. Try again in a minute.`);
    }
  };
}

const keyHelp = (code) => `To get a key (once, free):
  1. Sign in at https://${code}.goatcounter.com, open the menu under your name, then API.
  2. Make a key with only "Read statistics" ticked.
  3. Add this line to the file .env in the project folder:
       GOATCOUNTER_TOKEN=the-key
     Git ignores that file, and it is never put online.`;

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const range = dayRange(process.argv.slice(2));
    const lists = appLists(fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8'));
    if (process.env.GOATCOUNTER_TOKEN === undefined && fs.existsSync(path.join(ROOT, '.env'))) process.loadEnvFile(path.join(ROOT, '.env'));
    const token = (process.env.GOATCOUNTER_TOKEN || '').trim();
    if (!token) throw new Error(`No GoatCounter key yet.\n\n${keyHelp(lists.code)}`);
    const { hits, known } = await collect(reader(lists.code, token), range);
    console.log(render(summarise(hits, lists, known), range));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
