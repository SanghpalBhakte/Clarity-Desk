// ==================================================================
// Clarity Desk: OCR TEST-KIT ACCURACY (real pipeline, real images)
// ==================================================================
// Runs the REAL timetable scanner from app.js -- real image preprocessing,
// real Tesseract.js, in real headless Chromium -- on every image in
// timetable-test-kit/images that has a hand-checked answer in
// timetable-test-kit/expected-output, and scores the result.
//
// Unlike the other verify_* scripts (which feed hand-built fake OCR output),
// this catches failures that only show up on real pixels: e.g. the deskew
// bug fixed in v158 rotated a 1-degree-tilted scan by ~13 degrees and every
// mocked test still passed while real scans scored 0%.
//
// Scoring unit: (day, period, subject). Merged vs split rows score the
// same -- what counts is which subject lands in which period on which day.
// The "in the review" line is stricter: names as the student sees them, and
// wrong rows that say "Ready" counted on their own.
//
//   npm run test:ocr-kit      on-device scanner only; no API calls
//   npm run test:ocr-kit:ai   full pipeline incl. the vision-AI fallback,
//                             using the keys in firebase-config.local.js
//                             (spends a few AI calls per image)
//   npm run test:ocr-kit:ai   full pipeline through the live AI proxy
//                             (ai-proxy/ Cloudflare Worker); no keys are
//                             loaded into the page at all
//   npm run test:ocr-kit -- --proxy http://127.0.0.1:8787
//                             same, against `npx wrangler dev` in ai-proxy/
//   extra flags: --only sample-01   run one image
//                --provider workersai --models @cf/google/gemma-4-26b-a4b-it
//                                   score ONE vision provider (gemini, groq,
//                                   openrouter, workersai), optionally with
//                                   its model list replaced -- for comparing
//                                   free models as the catalogs change
//                --verbose          stream AI provider log lines (keys redacted)
//                --rows             list every row that isn't right, as the review shows it
//                --dump             print the AI's raw cells and column check
//                --save runs.jsonl  add one line per image (score, time, which
//                                   AI, the rows read, the raw answers) to compare averages later
//                --replay runs.jsonl  read a --save file's raw answers again with the
//                                   code as it is now: no AI call, nothing sent
//
// Needs internet (Tesseract.js loads from jsDelivr, exactly as the app
// does) and Playwright's Chromium (already used by `npm run test:visual`).
// Not part of `npm test` for those two reasons.
// ==================================================================
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from '@playwright/test';
import { scoreScan } from './helpers/scan-score.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// --kit <folder> scores a different fixture set with the same layout
// (images/ + expected-output/), e.g. the web-practice kit kept out of git.
const kitIdx = process.argv.indexOf('--kit');
const KIT = kitIdx !== -1 ? path.resolve(ROOT, process.argv[kitIdx + 1]) : path.join(ROOT, 'timetable-test-kit');
if (!fs.existsSync(path.join(KIT, 'expected-output'))) {
  console.log(`⏭  Skipped: no kit at ${path.relative(ROOT, KIT) || KIT} (expected images/ and expected-output/ there).`);
  process.exit(0);
}
const proxyIdx = process.argv.indexOf('--proxy');                    // e.g. --proxy http://127.0.0.1:8787
const PROXY = proxyIdx !== -1 ? process.argv[proxyIdx + 1] : null;
const AI_MODE = process.argv.includes('--ai') || !!PROXY;
// The page runs at the real site address (see below). Chromium blocks a public
// site from calling localhost (Local Network Access), so a local proxy from
// `wrangler dev` is reached same-origin through /__localproxy and forwarded
// from Node instead.
const SITE = 'https://claritydesk.web.app';
const LOCAL_PROXY = !!PROXY && /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\/?$/i.test(PROXY);
const PAGE_PROXY = LOCAL_PROXY ? `${SITE}/__localproxy` : PROXY;
const VERBOSE = process.argv.includes('--verbose');                  // stream AI provider log lines
const DUMP = process.argv.includes('--dump');                        // print the AI's raw grid answer (cells + column check)
const ROWS = process.argv.includes('--rows');                        // list every row that isn't right, as the review shows it
const onlyIdx = process.argv.indexOf('--only');                        // e.g. --only sample-01 or --only sample-01,sample-02
const ONLY = onlyIdx !== -1 ? process.argv[onlyIdx + 1] : null;
const argAfter = (flag) => { const i = process.argv.indexOf(flag); return i !== -1 ? process.argv[i + 1] : null; };
const SAVE = argAfter('--save');
const REPLAY = argAfter('--replay') ? fs.readFileSync(argAfter('--replay'), 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(r => r.raw) : null;
const FORCE_PROVIDER = argAfter('--provider');
const FORCE_MODELS = argAfter('--models') ? argAfter('--models').split(',') : null;
// Never let an API key reach the terminal, even in --verbose.
const redact = (s) => String(s)
  .replace(/key=[^&\s"']+/gi, 'key=<redacted>').replace(/AIza[0-9A-Za-z_-]{20,}/g, '<redacted>')
  .replace(/sk-or-[0-9A-Za-z_-]{10,}/g, '<redacted>').replace(/gsk_[0-9A-Za-z]{10,}/g, '<redacted>')
  .replace(/Bearer\s+\S+/g, 'Bearer <redacted>');

// Floors are set just under what each image measured when this test was
// written (on-device, v158: sample-01 37% recall / 55% precision; AI grid
// format with gemini-flash-lite: 98/100, 96/100, 95/84). They exist to
// catch regressions, not to certify quality -- raise them as scans improve.
// sample-07 (Dec 2026 SY-AIDS phone photo, three batches per lab cell) has
// no measurement yet: its AI floor is the goal, every class read in one scan.
// sample-08 and sample-09 (made-up, 24 classes) must give 22 of 24 online.
// On the phone (raised 2026-12-26): 42/46, 34/46, 17/43, 43/43, 20/24, 18/24.
const FLOORS = AI_MODE || REPLAY
  ? { 'sample-01': { recall: 0.85, precision: 0.90 }, 'sample-02': { recall: 0.85, precision: 0.90 }, 'sample-03': { recall: 0.80, precision: 0.70 }, 'sample-07': { recall: 0.90, precision: 0.90 }, 'sample-08': { recall: 0.91, precision: 0.90 }, 'sample-09': { recall: 0.91, precision: 0.90 } }
  : kitIdx !== -1 ? {} // another kit reuses these names
  : { 'sample-01': { recall: 0.85, precision: 0.85 }, 'sample-02': { recall: 0.70, precision: 0.70 }, 'sample-03': { recall: 0.35, precision: 0.40 }, 'sample-07': { recall: 0.95, precision: 0.95 }, 'sample-08': { recall: 0.75, precision: 0.75 }, 'sample-09': { recall: 0.70, precision: 0.70 } };

// The same for what the student sees in the review, on the phone (2026-12-26):
// [fewest hours with the right class, most wrong classes that look Ready].
// Lower the second number when a fix makes it possible; never raise it.
const SEEN = AI_MODE || REPLAY ? {}
  : kitIdx === -1 ? { 'sample-01': [42, 0], 'sample-02': [32, 0], 'sample-03': [20, 0], 'sample-07': [42, 0], 'sample-08': [23, 0], 'sample-09': [23, 0] }
  : path.basename(KIT) === 'scanner-practice-kit' ? { 'sample-07': [56, 0], 'sample-08': [0, 0], 'sample-09': [0, 0], 'sample-10': [0, 0], 'sample-11': [55, 0], 'sample-12': [50, 0] }
  : {};
// What the app says it could not read (phoneReadProblem). Every other picture must say nothing.
const SAYS = !AI_MODE && !REPLAY && path.basename(KIT) === 'scanner-practice-kit' ? { 'sample-08': 'unreadable', 'sample-09': 'across', 'sample-10': 'shared' } : {};

// ── Build a page containing the real pipeline slice of app.js ─────────
const appLines = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8').split('\n');
const lineOf = (prefix) => {
  const i = appLines.findIndex(l => l.startsWith(prefix));
  if (i === -1) throw new Error(`app.js marker not found: "${prefix}" -- update verify_ocr_test_kit.mjs if this code moved`);
  return i;
};
const aiStart = lineOf('const AIService = {');
const pipelineEnd = lineOf('function triggerTimetableImport');
const ttm = lineOf('function timeToMinutes');
const brk = lineOf('function isBreakEntry');
const pipelineJs = [
  'window.__loadingMsgs = [];',
  'function getSubjectList() { return []; }',            // fresh student, no saved subjects
  'function safeGetStorage(k, d) { return d; }',
  appLines.slice(aiStart, pipelineEnd).join('\n'),
  appLines.slice(ttm, ttm + 6).join('\n'),
  appLines.slice(lineOf('function formatDisplayTime('), lineOf('if (typeof window !== \'undefined\') {')).join('\n'),
  appLines.slice(brk, appLines.indexOf('}', brk) + 1).join('\n'),
  // The parsers live in timetable-ocr.js; app.js's extractTimetableFromImage uses it once TimetableOcr is set.
  fs.readFileSync(path.join(ROOT, 'timetable-ocr.js'), 'utf8').replace(/^export function /m, 'function '),
  'TimetableOcr = createTimetableOcr(timetableOcrDeps());',
  // The review's own clean-up and its Ready / Check marks (showTimetablePreviewModal), without its screen.
  'var termChoice, pendingTimetableLink, pendingTimetableFromScan, _scanStartedAt, reviewTrail, reviewRow, reviewNewRow, reviewAsked, liveProfile = null, KEY_USER_BATCH = "";',
  ...['trackUsage', 'keepSheetAboveKeyboard', 'c2NameHTML', 'escAttr_cd', 'escHtml_cd', 'subjectShortName', 'semesterQuestion', 'reviewFirstStep', 'showReviewStep'].map(f => `function ${f}() {}`),
  'function semesterLocal() { return true; }',
  appLines.slice(lineOf('let pendingExtractedSchedule = [];'), lineOf('const PREVIEW_TYPES = ')).join('\n'),
  appLines.slice(lineOf('function classTimesBackwards('), appLines.indexOf('}', lineOf('function classTimesBackwards(')) + 1).join('\n'),
  `function reviewRows(schedule) {
    showTimetablePreviewModal(schedule, { fromScan: true });
    document.getElementById('tt-preview-backdrop').remove();
    markPreviewOverlaps(pendingExtractedSchedule);
    return pendingExtractedSchedule.map(r => ({ ...r, status: previewNeedsCheck(r) ? 'Check' : r.type === 'off' ? 'Off' : 'Ready' }));
  }`,
  'window.__ocr = { extractTimetableFromImage, AIService, reviewRows };'
].join('\n');
const keyScript = REPLAY
  ? '<script>window.CAMPUS_OS_AI_PROXY = "https://replay.invalid";</script>'   // a reader is set up; its calls are replaced below
  : PROXY
  ? `<script>window.CAMPUS_OS_AI_PROXY = ${JSON.stringify(PAGE_PROXY)};</script>`
  : AI_MODE
  ? `<script src="/firebase-config.local.js"></script>
     <script>
       window.CAMPUS_OS_GEMINI_KEY = (window.ENV || {}).GEMINI_API_KEY || null;
       window.CAMPUS_OS_GROQ_KEY = (window.ENV || {}).GROQ_API_KEY || null;
       window.CAMPUS_OS_OPENROUTER_KEY = (window.ENV || {}).OPENROUTER_API_KEY || null;
     </script>`
  : '';
const pageHtml = `<!doctype html><html><head><meta charset="utf-8"></head><body>${keyScript}<script src="/__pipeline.js"></script></body></html>`;

if (AI_MODE && !PROXY && !fs.existsSync(path.join(ROOT, 'firebase-config.local.js'))) {
  console.error('✗ --ai needs firebase-config.local.js with your AI keys.');
  process.exit(1);
}

// Serves ONLY the generated page, the kit images, and (in --ai mode) the
// local key file -- nothing else from the repo.
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const send = (type, body) => { res.writeHead(200, { 'Content-Type': type }); res.end(body); };
  if (url === '/') return send('text/html', pageHtml);
  if (url === '/__pipeline.js') return send('text/javascript', pipelineJs);
  if (AI_MODE && !PROXY && url === '/firebase-config.local.js') return send('text/javascript', fs.readFileSync(path.join(ROOT, 'firebase-config.local.js')));
  const m = url.match(/^\/images\/([\w.-]+\.(jpe?g|png))$/i);
  if (m && fs.existsSync(path.join(KIT, 'images', m[1]))) {
    return send(/png$/i.test(m[1]) ? 'image/png' : 'image/jpeg', fs.readFileSync(path.join(KIT, 'images', m[1])));
  }
  res.writeHead(404); res.end();
});

// ── Scoring (same rules as the kit's README describes) ────────────────
const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const APP_DAY = { Mon: 'monday', Tue: 'tuesday', Wed: 'wednesday', Thu: 'thursday', Fri: 'friday', Sat: 'saturday' };
const toMin = (t) => {
  const m = String(t || '').match(/^\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!m) return null;
  let h = +m[1]; const mer = (m[3] || '').toUpperCase();
  if (mer === 'PM' && h < 12) h += 12;
  if (mer === 'AM' && h === 12) h = 0;
  return h * 60 + (+m[2]);
};
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const ALIASES = [
  [['digitalelectronic', 'demp', 'dmp'], 'DEMP'], [['datastructure'], 'DS'], [['probability', 'pbst'], 'PBST'],
  [['business', 'bussiness', 'bmfa'], 'BMFA'], [['constitution', 'coi'], 'COI'], [['webdev', 'webdevelopment'], 'WD'],
  [['communityengagement'], 'CE'], [['openelective1', 'oe1'], 'OE-1'], [['openelective2', 'oe2'], 'OE-2'], [['multidisciplinary', 'mdm'], 'MDM']
];
// A sample may carry its own "aliases": { "ABBR": ["full name", ...] }.
// When it does, those (longest first) replace the built-in list above,
// which was written for samples 01-03 and would misfile other colleges'
// subjects (e.g. "Data Structures and Algorithms" -> DS).
let LOCAL = null;
const setLocalAliases = (aliases) => {
  LOCAL = aliases ? Object.entries(aliases)
    .flatMap(([abbr, names]) => [abbr, ...names].map(x => [norm(x), norm(abbr)]))
    .filter(([needle]) => needle.length >= 2)
    .sort((a, b) => b[0].length - a[0].length) : null;
};
const key = (s) => {
  const n = norm(s);
  if (LOCAL) {
    const exact = LOCAL.find(([needle]) => needle === n);
    if (exact) return exact[1];
    const hit = LOCAL.find(([needle]) => needle.length >= 4 && n.includes(needle));
    return hit ? hit[1] : (n || '?');
  }
  for (const [needles, k] of ALIASES) if (needles.some(x => n.includes(x))) return k;
  return ({ ds: 'DS', wd: 'WD', ce: 'CE' })[n] || n || '?';
};

function score(expected, schedule) {
  setLocalAliases(expected.aliases);
  const periods = new Map(expected.periods.filter(p => p.type === 'class').map(p => [p.period, [toMin(p.start), toMin(p.end)]]));
  const E = new Map(); const bump = (map, k) => map.set(k, (map.get(k) || 0) + 1);
  for (const d of DAYS) for (const slot of expected.grid[d] || []) for (const p of slot.periods) {
    if (!periods.has(p)) continue;
    for (const e of slot.entries) bump(E, `${d}|${p}|${key(e.subject_abbr)}`);
  }
  const vocab = new Set([...E.keys()].map(k => k.split('|')[2]));
  // A row that gives a subject's full name (e.g. "Engineering Chemistry D1"
  // for EC) counts as that subject, using the sample's own legend.
  const legend = (expected.subject_legend || [])
    .map(l => [norm(l.subject), key(l.abbr)]).filter(([full, k]) => full.length >= 6 && vocab.has(k));
  const canon = (row) => {
    for (const s of [row.subject, row.code]) {
      const k = key(s); if (vocab.has(k)) return k;
      for (const c of String(s || '').match(/\(([^)]+)\)/g) || []) { const ck = key(c); if (vocab.has(ck)) return ck; }
      const n = norm(s);
      // The full name first: "Indian Knowledge System" also ends in "EM".
      const named = legend.find(([full]) => n.includes(full)); if (named) return named[1];
      const hit = [...vocab].filter(v => n.endsWith(v) || (v.length >= 3 && n.includes(v))).sort((a, b) => b.length - a.length)[0];
      if (hit) return hit;
    }
    return key(row.subject);
  };
  const G = new Map();
  for (const r of schedule) {
    const d = APP_DAY[r.day]; const s = toMin(r.time), e = toMin(r.end);
    if (!d || s === null || e === null) continue;
    for (const [p, [ps, pe]] of periods) if (pe > ps && Math.min(e, pe) - Math.max(s, ps) >= 0.5 * (pe - ps)) bump(G, `${d}|${p}|${canon(r)}`);
  }
  let matched = 0; for (const [k, v] of E) matched += Math.min(v, G.get(k) || 0);
  const totalE = [...E.values()].reduce((a, b) => a + b, 0), totalG = [...G.values()].reduce((a, b) => a + b, 0);
  const perDay = DAYS.map(d => {
    const miss = [], extra = []; let ok = 0, n = 0;
    for (const [k, v] of E) if (k.startsWith(d)) { n += v; const g = G.get(k) || 0; ok += Math.min(v, g); if (g < v) miss.push(k.split('|').slice(1).join(':')); }
    for (const [k, v] of G) if (k.startsWith(d) && v > (E.get(k) || 0)) extra.push(k.split('|').slice(1).join(':'));
    return `   ${d.slice(0, 3)}: ${ok}/${n}${miss.length ? '  missing ' + miss.join(', ') : ''}${extra.length ? '  extra ' + extra.join(', ') : ''}`;
  });
  return { recall: matched / Math.max(1, totalE), precision: totalG ? matched / totalG : 0, matched, totalE, totalG, perDay };
}

// ── Run ─────────────────────────────────────────────────────────────
console.log('==================================================================');
console.log(`🔬 OCR TEST-KIT ACCURACY: ${PROXY ? `full pipeline via AI proxy ${PROXY}` : REPLAY ? 'saved AI answers read again (no AI calls)' : AI_MODE ? 'full pipeline incl. vision AI' : 'on-device scanner only (no AI calls)'}`);
console.log('==================================================================');

await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch();
const page = await browser.newPage();
const logs = [];
page.on('console', m => {
  const t = m.text();
  logs.push(t);
  if (VERBOSE && /\[AIService\]|\[ExtractionPipeline\]/.test(t)) console.log('   · ' + redact(t.split('\n')[0]).slice(0, 180));
});
if (PROXY) {
  // Open the page at the real site address (served from this local server)
  // so the proxy sees the same Origin a student's browser sends -- the live
  // proxy never has to allow localhost.
  await page.route(`${SITE}/**`, async (route) => {
    const req = route.request();
    const reqPath = new URL(req.url()).pathname;
    if (LOCAL_PROXY && reqPath.startsWith('/__localproxy/')) {
      const headers = { ...req.headers(), origin: SITE };
      delete headers['content-length']; delete headers.host;
      try {
        const r = await fetch(PROXY.replace(/\/$/, '') + reqPath.slice('/__localproxy'.length), { method: req.method(), headers, body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postDataBuffer() });
        return route.fulfill({ status: r.status, headers: { 'Content-Type': r.headers.get('content-type') || 'application/json' }, body: Buffer.from(await r.arrayBuffer()) });
      } catch (err) {
        return route.fulfill({ status: 502, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: { message: `Local proxy ${PROXY} not reachable: ${err.message}` } }) });
      }
    }
    const r = await fetch(`http://127.0.0.1:${server.address().port}${new URL(route.request().url()).pathname}`);
    await route.fulfill({ status: r.status, headers: { 'Content-Type': r.headers.get('content-type') || 'application/octet-stream' }, body: Buffer.from(await r.arrayBuffer()) });
  });
  await page.goto(`${SITE}/`);
} else {
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
}

// Keep the last raw vision answer so --dump can show what the AI actually read.
await page.evaluate(() => {
  const AI = window.__ocr.AIService;
  const orig = AI.extractStructuredFromImage.bind(AI);
  window.__answers = [];
  AI.extractStructuredFromImage = async (...a) => { const r = await orig(...a); window.__lastVision = r; window.__answers.push(r); return r; };
});
if (REPLAY) await page.evaluate(() => {
  const AI = window.__ocr.AIService;
  AI.extractStructuredFromImage = async (b64, mime, prompt, onProvider) => {
    if (onProvider) onProvider('Gemini');
    const r = window.__replay.shift();
    if (!r) throw new Error('no saved answer for this call');
    window.__lastVision = r;
    return r;
  };
  AI.generateContentFromText = async () => { throw new Error('skipped (--replay)'); };
});

if (FORCE_PROVIDER) {
  await page.evaluate(([provider, models]) => {
    const AI = window.__ocr.AIService;
    // Every other vision leg (and the text-only repair fallback) is switched
    // off, so a score always belongs to the chosen provider alone.
    const legs = { gemini: 'generateContentFromImage', groq: 'callGroqVision', openrouter: 'callOpenRouterVision', workersai: 'callWorkersAIVision' };
    if (!legs[provider]) throw new Error(`--provider must be one of ${Object.keys(legs).join(', ')}`);
    const off = async () => { throw new Error('skipped (--provider)'); };
    for (const [name, method] of Object.entries(legs)) if (name !== provider) AI[method] = off;
    AI.generateContentFromText = off;
    if (models) {
      if (provider === 'gemini') AI.getModelsList = () => models;
      if (provider === 'groq') AI.GROQ_VISION_MODEL = models[0];
      if (provider === 'openrouter') AI.OPENROUTER_VISION_MODELS = models;
      if (provider === 'workersai') AI.WORKERS_AI_VISION_MODELS = models;
    }
  }, [FORCE_PROVIDER, FORCE_MODELS]);
  console.log(`(vision limited to ${FORCE_PROVIDER}${FORCE_MODELS ? ': ' + FORCE_MODELS.join(', ') : ''})`);
}

const samples = fs.readdirSync(path.join(KIT, 'expected-output'))
  .filter(f => /^sample-\d+\.json$/.test(f))
  .filter(f => !ONLY || ONLY.split(',').some(id => f.startsWith(id)))
  .sort();
let passed = 0, failed = 0;
const jobs = REPLAY ? samples.flatMap(file => REPLAY.filter(r => `${r.id}.json` === file).map(r => [file, r.raw])) : samples.map(file => [file]);
for (const [file, saved] of jobs) {
  const id = file.replace('.json', '');
  const expected = JSON.parse(fs.readFileSync(path.join(KIT, 'expected-output', file), 'utf8'));
  const image = expected.source_image;
  if (!fs.existsSync(path.join(KIT, 'images', image))) { console.error(`✗ [FAIL] ${id}: image ${image} missing from ${path.relative(ROOT, KIT)}/images`); failed++; continue; }
  logs.length = 0;
  const t0 = Date.now();
  let result;
  try {
    result = await page.evaluate(async ([url, readMode, saved]) => {
      window.__answers = [];
      window.__replay = saved || [];
      const blob = await (await fetch(url)).blob();
      const dataUrl = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
      return await window.__ocr.extractTimetableFromImage(dataUrl.split(',')[1], blob.type, readMode);
    }, [`/images/${image}`, AI_MODE || REPLAY ? 'online' : 'device', saved]);
    if (SAVE && AI_MODE) result.raw = await page.evaluate(() => window.__answers);
  } catch (err) {
    console.error(`✗ [FAIL] ${id}: pipeline threw -- ${err.message}`); failed++; continue;
  }
  const seconds = (Date.now() - t0) / 1000;
  const s = score(expected, result?.schedule || []);
  // What the student sees after the review's clean-up, scored strictly (tests/helpers/scan-score.mjs).
  const seen = scoreScan(expected, await page.evaluate(rows => window.__ocr.reviewRows(rows), result?.schedule || []));
  const okLine = logs.find(l => /Vision extraction succeeded with/.test(l)) || '';
  const model = okLine.match(/model: ([@\w.:/-]+)/) || (okLine.includes('with Groq') ? [null, 'Groq'] : null);
  // Which real model an alias like gemini-flash-lite-latest answered as.
  const served = model && logs.map(l => l.match(/Gemini (\S+) is served by (\S+)/)).find(m => m && m[1] === model[1]);
  if (served) model[1] = `${model[1]} (served by ${served[2]})`;
  // No answer: say why, so a failed run doesn't need --verbose to explain it.
  const why = !model && AI_MODE ? logs.filter(l => /failed/i.test(l) && /\[AIService\]/.test(l) && !/skipped \(--provider\)/.test(l)).pop() : null;
  const floor = FLOORS[id] || { recall: 0, precision: 0 };
  const [fewest, mostWrong] = SEEN[id] || [0, Infinity];
  const seenOk = seen.right + seen.untidy >= fewest && seen.wrongReady <= mostWrong;
  const said = result?.problem || '', saidOk = !SEEN[id] || said === (SAYS[id] || '');
  const ok = s.recall >= floor.recall && s.precision >= floor.precision && seenOk && saidOk;
  const line = `${id}: recall ${s.matched}/${s.totalE} = ${(s.recall * 100).toFixed(0)}% (floor ${(floor.recall * 100).toFixed(0)}%), precision ${(s.precision * 100).toFixed(0)}% (floor ${(floor.precision * 100).toFixed(0)}%) -- ${seconds.toFixed(1)}s${result?.needsReview ? `, review note: ${result.needsReview}` : ''}${said ? `, says: ${said}` : ''}${model ? `, AI model ${model[1]}` : REPLAY ? ', saved answer' : AI_MODE ? ', AI not used/failed' : ''}`;
  if (ok) { console.log(`✓ [PASS] ${line}`); passed++; } else { console.error(`✗ [FAIL] ${line}`); failed++; }
  if (SAVE) fs.appendFileSync(SAVE, JSON.stringify({ id, at: new Date().toISOString(), matched: s.matched, totalE: s.totalE, totalG: s.totalG, seconds, model: model ? model[1] : null, needsReview: result?.needsReview || false, schedule: result?.schedule || [], raw: result?.raw }) + '\n');
  if (!seenOk) console.log(`   in the review it must have at least ${fewest} right hours and at most ${mostWrong} wrong but Ready`);
  if (!saidOk) console.log(`   it must say "${SAYS[id] || 'nothing'}", not "${said || 'nothing'}"`);
  if (why) console.log(`   why: ${redact(why).slice(0, 300)}`);
  console.log(`   in the review: ${seen.right} right + ${seen.untidy} untidy of ${seen.hours} hours, wrong but Ready ${seen.wrongReady}, untidy but Ready ${seen.untidyReady}, wrong and marked ${seen.wrongMarked}, right but marked ${seen.rightMarked}, lab groups ${seen.groups.right}/${seen.groups.of}`);
  s.perDay.forEach(l => console.log(l));
  if (ROWS) logs.filter(l => l.startsWith('[TimetableOCR] Boxes read')).forEach(l => console.log(`     ${l}`));
  if (ROWS) seen.rows.filter(r => r.verdict !== 'right').forEach(r => console.log(`     ${r.status.padEnd(5)} ${r.verdict.padEnd(11)} ${r.day} ${r.time}-${r.end} ${r.subject} [${(r.batches || []).join(', ')}] room ${r.room || '-'} teacher ${r.teacher || '-'}`));
  if (DUMP) {
    const raw = await page.evaluate(() => { const r = window.__lastVision; window.__lastVision = null; return r; });
    if (!raw) console.log('   (no AI answer to dump)');
    else {
      console.log('   AI cells:');
      (raw.schedule || []).forEach(c => console.log(`     ${c.day} [${(c.periods || []).join(',')}] ${(c.entries || []).map(e => `${e.code || e.subject}${e.batch ? '-' + e.batch : ''}`).join(' | ')}`));
      console.log('   AI column check:');
      Object.entries(raw.columns || {}).forEach(([d, row]) => console.log(`     ${d}: ${JSON.stringify(row)}`));
    }
  }
}

await browser.close();
server.close();
console.log('========================================');
console.log(`TOTAL IMAGES CHECKED: ${passed + failed}`);
console.log(`PASSED: ${passed}`);
console.log(`FAILED: ${failed}`);
console.log('========================================');
if (failed) process.exit(1);
