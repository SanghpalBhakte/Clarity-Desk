// =====================================================================
// UI Council — screenshots + measured checks for one screen
// =====================================================================
// Seeds sample data, freezes the clock, and saves screenshots of one
// screen in both themes at phone and laptop size. Alongside them it
// writes checks.json: text whose contrast is below WCAG AA and phone tap
// targets smaller than 44 px, measured in the page, so the council argues
// about design, not about numbers it guessed.
//
//   npm run ui:shots -- --screen tasks --out <dir>
//     Serves the LOCAL files (tests/serve.mjs) and drives Chromium. Port: the
//     worktree's own (tests/helpers/port.cjs), so sessions side by side never
//     shoot each other's app; 4179 in the main folder, so a stale 4173 server
//     can't answer instead. --mcp always uses 4179.
//
//   npm run ui:shots -- --screen tasks --out <dir> --mcp
//     For when Chromium can't start here (the Claude Code Bash sandbox):
//     writes <dir>/mcp-job.js for the Playwright MCP tool
//     (browser_run_code_unsafe with `filename`). Start the server first:
//     PORT=4179 node tests/serve.mjs. The tool returns only the failed
//     checks (clean views as one "ok" line); save that as <dir>/checks.json.
//
//   --crop <selector>   shoot only that element (e.g. .tk-strip) instead of the
//                       page: fewer pixels for a reviewer to read.
//   --desk messy        the messy desk from docs/POLISH.md (tests/messy-desk.mjs)
//   --desk messy-holiday  the same desk on a holiday break (the holiday Briefing and Today).
//                       at its own clock, instead of the busy task list.
//   --scale <n>         phone pixel ratio (default 2); 1 halves the image size.
//   --widths 1280,1920  laptop widths to shoot instead of 1440; files end in
//                       -desktop-<width>.png.
//   --phones 320,360    phone widths to shoot instead of 390; files end in
//                       -mobile-<width>.png.
//   --screen scan-review  the timetable scan review sheet (#539) over a sample
//                       scan (the week, after picking a lab group): long names, two lab groups, a blank and a "not a
//                       subject" row. Checks measure the sheet, not the page under it.
//   Direct runs are cached in test-results/ui-council-cache/<hash>/, keyed on
//   index.html, app.js, style.css, data.js, this script, the screen and the
//   options (--crop, --desk, --scale, --widths).
//   Same hash = files copied back, no browser. --fresh skips the cache.
//   (--mcp runs inside the browser tool, which has no file access: no cache.)
//
// Each view gets a fresh browser context, so nothing touches real storage.
// =====================================================================

import { spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { folderPort } from '../../tests/helpers/port.cjs';
import { MESSY_DESK, MESSY_FLAGS, MESSY_AT } from '../../tests/messy-desk.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = {};
process.argv.slice(2).forEach((a, i, all) => {
  if (a.startsWith('--')) args[a.slice(2)] = all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true;
});
const SCREEN = args.screen || 'tasks';
const OUT = path.resolve(args.out || path.join(ROOT, 'test-results', 'ui-council', SCREEN));
const PORT = args.port || (args.mcp || folderPort() === '4173' ? '4179' : folderPort());
const BASE = `http://127.0.0.1:${PORT}`;

// Same instant and profile the visual tests use, so shots match them.
const FIXED_NOW = '2026-02-10T09:15:00';
const PROFILE = { name: 'Sanghpal Bhakte', rollNo: '202501128002', college: 'JNEC', branch: 'AI & Data Science', year: '2nd Year', batch: 'A2' };
const THEMES = ['paper-slate', 'midnight-ink'];
// Phone at 2x so small type stays legible to reviewers; laptop at 1x to
// keep the image (and the reviewers' reading cost) small.
const SIZES = { mobile: { width: 390, height: 844, scale: 2 }, desktop: { width: 1440, height: 980, scale: 1 } };

// A busy week with the awkward cases a real student hits: overdue work,
// a long subject name, a long title, no deadline, done items.
const BUSY_TASKS = [
  { id: 'u-1', title: 'DBMS assignment 3 (ER diagrams)', subject: 'Database Management Systems', code: 'DBMS', taskType: 'assignment', dueDate: '2026-02-09', priority: 'high', status: 'pending' },
  { id: 'u-2', title: 'Lab journal sign-off', subject: 'Data Structures Lab', code: 'DSL', taskType: 'assignment', dueDate: '2026-02-10', startTime: '13:30', priority: 'medium', status: 'pending' },
  { id: 'u-3', title: 'Revise trees and graphs before the unit test on Thursday morning', subject: 'Data Structures', code: 'DS', taskType: 'study', dueDate: '2026-02-11', priority: 'medium', status: 'pending' },
  { id: 'u-4', title: 'Unit test 1', subject: 'Probability, Statistics and Queuing Theory', code: 'PSQT', taskType: 'exam', dueDate: '2026-02-12', priority: 'high', status: 'pending' },
  { id: 'u-5', title: 'Mini project synopsis', subject: 'General', code: 'GEN', taskType: 'project', dueDate: '2026-02-14', priority: 'low', status: 'pending' },
  { id: 'u-6', title: 'Read chapter 4', subject: 'Computer Networks', code: 'CN', taskType: 'study', noDeadline: true, priority: 'low', status: 'pending' },
  { id: 'u-7', title: 'OS worksheet', subject: 'Operating Systems', code: 'OS', taskType: 'assignment', dueDate: '2026-02-08', priority: 'medium', status: 'submitted' },
];

// A sample timetable scan for the review sheet, with what trips a phone up.
const SCAN_SCHEDULE = [
  { day: 'Mon', time: '09:00', end: '10:00', subject: 'Probability, Statistics and Queuing Theory', code: 'PSQT', room: '304', teacher: 'Prof. Kulkarni', type: 'lecture' },
  { day: 'Mon', time: '10:00', end: '11:00', subject: 'Database Management Systems', code: 'DBMS', room: '210', teacher: 'Dr. Patil', type: 'lecture', subjectInferred: true },
  { day: 'Mon', time: '11:15', end: '13:15', subject: 'Data Structures Lab', code: 'DSL', room: 'Lab 2', teacher: 'Prof. Joshi', type: 'lab', batches: ['A1'] },
  { day: 'Mon', time: '11:15', end: '13:15', subject: 'Computer Networks Lab', code: 'CNL', room: 'Lab 3', teacher: 'Prof. Rao', type: 'lab', batches: ['A2'] },
  { day: 'Mon', time: '14:00', end: '15:00', subject: '', type: 'lecture', isUncertain: true },
  { day: 'Tue', time: '09:00', end: '10:00', subject: 'Room 304', type: 'lecture' },
  { day: 'Tue', time: '10:00', end: '11:00', subject: 'Operating Systems', code: 'OS', room: '305', teacher: 'Dr. Deshmukh', type: 'lecture' },
  { day: 'Wed', time: '09:00', end: '10:00', subject: 'Computer Networks', code: 'CN', room: '304', teacher: 'Prof. Rao', type: 'lecture' },
];

const SCREENS = {
  tasks: { page: 'assignments', states: { busy: BUSY_TASKS, empty: [] } },
  today: { page: 'dashboard', states: { busy: BUSY_TASKS, empty: [] } },
  timetable: { page: 'timetable', states: { busy: BUSY_TASKS } },
  calendar: { page: 'calendar', states: { busy: BUSY_TASKS } },
  subjects: { page: 'subjects', states: { busy: BUSY_TASKS } },
  settings: { page: 'settings', states: { busy: BUSY_TASKS } },
  // navigateTo('summary') draws the Briefing inside #page-resources; #page-summary stays empty.
  briefing: { page: 'summary', root: 'resources', states: { busy: BUSY_TASKS } },
  'scan-review': { page: 'timetable', rootId: 'tt-preview-backdrop', scan: SCAN_SCHEDULE, states: { busy: BUSY_TASKS } },
};

// Self-contained on purpose: it is also serialised into mcp-job.js, so it
// may only use its arguments (no imports, no outer variables).
async function runShots(browser, cfg) {
  function measure({ rootId, isMobile }) {
    const root = document.getElementById(rootId) || document.body;
    const lum = ([r, g, b]) => {
      const c = [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    // rgb()/rgba() give 0-255; color-mix() comes back as color(srgb r g b [/ a]) with 0-1 channels.
    const rgba = (s) => {
      const n = (s.match(/[\d.]+/g) || []).map(Number);
      return /^color\(srgb\s/.test(s) ? [n[0] * 255, n[1] * 255, n[2] * 255, ...n.slice(3)] : n;
    };
    const bgOf = (el) => {
      for (let n = el; n; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.backgroundImage !== 'none') return null; // gradient/image: can't measure, skip
        const c = rgba(cs.backgroundColor);
        if (c.length >= 3 && (c[3] === undefined || c[3] > 0.5)) return c;
      }
      return rgba(getComputedStyle(document.body).backgroundColor);
    };
    const visible = (el) => {
      // checkVisibility() also catches content inside a closed <details>.
      if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.1;
    };
    const label = (el) => (el.innerText || el.getAttribute('aria-label') || el.className || el.tagName).toString().trim().replace(/\s+/g, ' ').slice(0, 60);

    const contrast = [];
    let measured = 0;
    let skipped = 0;
    const seen = new Set();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const el = t.parentElement;
      if (!el || !t.textContent.trim() || !visible(el) || seen.has(el)) continue;
      seen.add(el);
      const cs = getComputedStyle(el);
      const fg = rgba(cs.color);
      const bg = bgOf(el);
      if (!bg) { skipped++; continue; }
      measured++;
      const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      const size = parseFloat(cs.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
      const need = large ? 3 : 4.5;
      if (ratio < need) contrast.push({ text: label(el), ratio: Math.round(ratio * 100) / 100, need, fontSize: size });
    }

    // A positioned ::before/::after with negative insets widens the real
    // hit area (the task checkbox uses inset: -10px), so count it.
    const hitBox = (el) => {
      const r = el.getBoundingClientRect();
      let w = r.width;
      let h = r.height;
      for (const pseudo of ['::before', '::after']) {
        const ps = getComputedStyle(el, pseudo);
        if (ps.content === 'none' || ps.position !== 'absolute') continue;
        const grow = (side) => Math.max(0, -(parseFloat(ps[side]) || 0));
        w = Math.max(w, r.width + grow('left') + grow('right'));
        h = Math.max(h, r.height + grow('top') + grow('bottom'));
      }
      return { w: Math.round(w), h: Math.round(h) };
    };

    // Only the screen's own controls: the app's nav/dock are judged elsewhere.
    // tapTargets: below WCAG 2.5.8 AA (24 x 24), a measured fail.
    // tapComfort: under 44 px both ways, advice only (a narrow but 44-tall
    // chip in a spaced row is fine for a thumb).
    const tapTargets = [];
    const tapComfort = [];
    if (isMobile) {
      const els = [...root.querySelectorAll('button, a[href], [role="button"], input, select, [onclick]')].filter(visible);
      const rects = els.map((el) => el.getBoundingClientRect());
      // WCAG spacing exception: an undersized target still passes when a
      // 24 px square centred on it overlaps no other target.
      const spaced = (i) => {
        const r = rects[i];
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const sq = { l: cx - 12, r: cx + 12, t: cy - 12, b: cy + 12 };
        return rects.every((o, j) => j === i || els[j].contains(els[i]) || els[i].contains(els[j]) ||
          o.right <= sq.l || o.left >= sq.r || o.bottom <= sq.t || o.top >= sq.b);
      };
      els.forEach((el, i) => {
        const { w, h } = hitBox(el);
        const item = { text: label(el), width: w, height: h };
        if ((w < 24 || h < 24) && !spaced(i)) tapTargets.push(item);
        else if (w < 44 && h < 44) tapComfort.push(item);
      });
    }
    return { contrast, measured, skipped, tapTargets, tapComfort };
  }

  const checks = {};
  for (const [state, tasks] of Object.entries(cfg.states)) {
    for (const theme of cfg.themes) {
      for (const [size, vp] of Object.entries(cfg.sizes)) {
        // The empty state is checked once; it rarely differs by theme/size.
        if (state === 'empty' && (theme !== 'paper-slate' || size !== Object.keys(cfg.sizes)[0])) continue;
        // Phone sizes are a touch phone, not a narrow laptop window, so copy ("this phone") and
        // touch-only placement (toasts while typing) match what students see.
        const phone = size.startsWith('mobile');
        const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.scale, reducedMotion: 'reduce', isMobile: phone, hasTouch: phone });
        const page = await context.newPage();
        await page.clock.setFixedTime(new Date(cfg.now));
        await page.addInitScript(({ profile, tasks, theme, desk }) => {
          if (desk) {
            for (const [k, v] of Object.entries(desk)) localStorage.setItem(k, v);
          } else {
            localStorage.setItem('cos_onboarding_dismissed', 'true');
            localStorage.setItem('cos_onboarding_done', '1');
            localStorage.setItem('cos_profile', JSON.stringify(profile));
            localStorage.setItem('cos_custom_tasks', JSON.stringify(tasks));
          }
          localStorage.setItem('cos_theme', theme);
        }, { profile: cfg.profile, tasks, theme, desk: cfg.desk });
        await page.goto(cfg.base + '/', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => typeof window.navigateTo === 'function');
        await page.evaluate((p) => window.navigateTo(p), cfg.page);
        if (cfg.scan) {
          await page.evaluate((s) => window.showTimetablePreviewModal(s, { fromScan: true }), cfg.scan);
          await page.waitForSelector('#tt-preview-backdrop h2');
          await page.evaluate(() => document.querySelector('#tt-preview-backdrop [data-group]')?.click());
          await page.waitForSelector('#tt-preview-backdrop .ttp-wk');
          // A real scan takes longer than a milestone card stays up; don't shoot one over the sheet.
          await page.addStyleTag({ content: '.celebrate-card { display: none !important; }' });
        }
        await page.waitForTimeout(600);
        const name = `${state}-${theme}-${size}`;
        checks[name] = await page.evaluate(measure, { rootId: cfg.rootId || `page-${cfg.root || cfg.page}`, isMobile: phone });
        if (cfg.crop) {
          // Some elements only exist at one size (a laptop sheet, a phone bar): skip the sizes without it.
          const el = page.locator(cfg.crop).first();
          if (!(await el.isVisible())) { console.log(`--crop ${cfg.crop}: not shown at ${size}, skipped`); await context.close(); continue; }
          await el.screenshot({ path: `${cfg.out}/${name}.png` });
        } else if (size.startsWith('mobile')) {
          // A full-page capture draws the fixed nav and sticky add bar at
          // their scroll-0 spots over a taller page, which looks broken when
          // it isn't. Phone shots are what a student sees instead: the
          // screen as it opens and, when it scrolls, the end of the list.
          await page.screenshot({ path: `${cfg.out}/${name}.png` });
          const scrolls = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 4);
          if (scrolls) {
            await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
            await page.waitForTimeout(200);
            await page.screenshot({ path: `${cfg.out}/${name}-end.png` });
          }
        } else {
          await page.screenshot({ path: `${cfg.out}/${name}.png`, fullPage: true });
        }
        await context.close();
      }
    }
  }
  return checks;
}

function waitForServer(url, ms = 15000) {
  const end = Date.now() + ms;
  return new Promise((resolve, reject) => {
    const tick = () => fetch(url).then(() => resolve(), () => (Date.now() > end ? reject(new Error(`No server at ${url}`)) : setTimeout(tick, 200)));
    tick();
  });
}

function summarise(checks) {
  for (const [name, c] of Object.entries(checks)) {
    console.log(`  ${name}: ${c.contrast.length} contrast fails (of ${c.measured} measured, ${c.skipped} skipped), ${c.tapTargets.length} small tap targets`);
  }
}

async function main() {
  const screen = SCREENS[SCREEN];
  if (!screen) throw new Error(`Unknown screen "${SCREEN}". Known: ${Object.keys(SCREENS).join(', ')}`);
  fs.mkdirSync(OUT, { recursive: true });
  // The holiday runs 20 Nov to 5 Dec around the messy desk's clock (24 Nov), as in laptop-layouts.spec.ts.
  const DESKS = { messy: {}, 'messy-holiday': { cos_holiday: JSON.stringify({ on: true, since: '2026-11-20', until: '2026-12-05' }) } };
  if (args.desk && !DESKS[args.desk]) throw new Error(`Unknown desk "${args.desk}". Known: ${Object.keys(DESKS).join(', ')}`);
  const messy = !!args.desk;
  let sizes = args.scale ? { ...SIZES, mobile: { ...SIZES.mobile, scale: Number(args.scale) } } : SIZES;
  if (args.widths) {
    const widths = String(args.widths).split(',').map(Number);
    if (widths.some((w) => !Number.isInteger(w) || w < 320)) throw new Error(`Bad --widths "${args.widths}". Example: --widths 1280,1920`);
    const { desktop, ...rest } = sizes;
    sizes = { ...rest, ...Object.fromEntries(widths.map((w) => [`desktop-${w}`, { ...desktop, width: w }])) };
  }
  if (args.phones) {
    const phones = String(args.phones).split(',').map(Number);
    if (phones.some((w) => !Number.isInteger(w) || w < 280)) throw new Error(`Bad --phones "${args.phones}". Example: --phones 320,360,390`);
    const { mobile, ...rest } = sizes;
    sizes = { ...Object.fromEntries(phones.map((w) => [`mobile-${w}`, { ...mobile, width: w }])), ...rest };
  }
  const cfg = { base: BASE, out: OUT, page: screen.page, root: screen.root || null, rootId: screen.rootId || null, scan: screen.scan || null, states: messy ? { [args.desk]: [] } : screen.states, themes: THEMES, sizes, now: messy ? MESSY_AT : FIXED_NOW, profile: PROFILE, desk: messy ? { ...MESSY_FLAGS, ...MESSY_DESK, ...DESKS[args.desk] } : null, crop: typeof args.crop === 'string' ? args.crop : null };

  if (args.mcp) {
    const job = path.join(OUT, 'mcp-job.js');
    // The MCP tool echoes the job back into the conversation, so the job is
    // a tiny loader: the code and config sit beside it and are fetched from
    // the 4179 server. It returns only failures; a clean view is one line.
    const rel = path.relative(ROOT, OUT).split(path.sep).join('/');
    fs.writeFileSync(path.join(OUT, 'run-shots.js'), `(${runShots.toString()})`);
    fs.writeFileSync(path.join(OUT, 'cfg.json'), JSON.stringify(cfg));
    fs.writeFileSync(job, `async (page) => { const get = (f) => fetch('${BASE}/${rel}/' + f).then((r) => r.text());
const c = await eval(await get('run-shots.js'))(page.context().browser(), JSON.parse(await get('cfg.json')));
return Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.contrast.length || v.tapTargets.length ? v : 'ok: ' + v.measured + ' measured, ' + v.skipped + ' skipped, ' + v.tapComfort.length + ' under 44px'])); }\n`);
    console.log(job);
    return;
  }

  // Same inputs as last time: reuse the saved shots, skip the browser.
  const hash = crypto.createHash('sha1');
  for (const f of ['index.html', 'app.js', 'style.css', 'data.js', 'scripts/ui-council/shoot.mjs']) hash.update(fs.readFileSync(path.join(ROOT, f)));
  hash.update(JSON.stringify({ screen: SCREEN, cfg: { ...cfg, base: null, out: null } }));
  const cacheDir = path.join(ROOT, 'test-results', 'ui-council-cache', hash.digest('hex').slice(0, 16));
  if (!args.fresh && fs.existsSync(path.join(cacheDir, 'checks.json'))) {
    for (const f of fs.readdirSync(cacheDir)) fs.copyFileSync(path.join(cacheDir, f), path.join(OUT, f));
    const cached = JSON.parse(fs.readFileSync(path.join(OUT, 'checks.json'), 'utf8'));
    const shots = fs.readdirSync(cacheDir).filter((f) => f.endsWith('.png')).length;
    console.log(`Cache hit (${path.basename(cacheDir)}): ${shots} screenshots + checks.json copied to ${OUT}, no browser started`);
    summarise(cached);
    return;
  }

  const startedAt = Date.now();
  const { chromium } = await import('@playwright/test');
  const server = spawn(process.execPath, [path.join(ROOT, 'tests', 'serve.mjs')], { env: { ...process.env, PORT }, stdio: 'ignore' });
  let checks;
  try {
    await waitForServer(BASE);
    const browser = await chromium.launch();
    try {
      checks = await runShots(browser, cfg);
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
  }
  // A view with no text measured means measure() looked in the wrong place (the Briefing once
  // read 0 for every view, so its contrast checks never ran). Fail loudly, and cache nothing.
  const blank = Object.keys(checks).filter((k) => checks[k].measured + checks[k].skipped === 0);
  if (blank.length) throw new Error(`No text measured in #page-${cfg.root || cfg.page} for ${blank.join(', ')}: the screen is drawn somewhere else. Set root in SCREENS.`);
  fs.writeFileSync(path.join(OUT, 'checks.json'), JSON.stringify(checks, null, 2));
  // Start the cache entry empty so a --fresh rerun leaves no old shots in it.
  fs.rmSync(cacheDir, { recursive: true, force: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  // Count the files this run wrote: --crop can skip a size, and a phone shot can add an -end.png.
  const written = fs.readdirSync(OUT).filter((f) => /\.(png|json)$/.test(f) && fs.statSync(path.join(OUT, f)).mtimeMs >= startedAt);
  for (const f of written) fs.copyFileSync(path.join(OUT, f), path.join(cacheDir, f));
  console.log(`Saved ${written.filter((f) => f.endsWith('.png')).length} screenshots + checks.json to ${OUT}`);
  summarise(checks);
}

main().catch((err) => { console.error(err.message || err); process.exit(1); });
