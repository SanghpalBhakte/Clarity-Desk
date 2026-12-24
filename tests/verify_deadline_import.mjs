// ==================================================================
// Clarity Desk: WHATSAPP DEADLINE IMPORT (deadline-import.js)
// ==================================================================
// The parser that turns a WhatsApp class-group chat into deadline rows
// for the review list. Pure functions, no DOM, so it runs here in Node.
//
// Covers: the 10 reference messages (now = 20 Oct 2026, sent 19 Oct 2026
// 9 pm), all four WhatsApp layouts (sender, sent date, multi-line text),
// DD/MM vs MM/DD detection, repeated-reminder collapse, the task-field
// mapping, the .ics export, and a 5,000-line chat in under 300 ms.
// ==================================================================
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FIX = path.join(ROOT, 'tests', 'fixtures', 'deadline-import');

// package.json is "type": "commonjs", so load the browser ES module from source.
const src = fs.readFileSync(path.join(ROOT, 'deadline-import.js'), 'utf8');
const P = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));

let passed = 0, failed = 0;
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name}${detail ? `  -> ${detail}` : ''}`); }
}

const NOW = new Date(2026, 9, 20, 10, 0);
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDay = (d) => `${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`;
const fmtT = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const describe = (c) => c ? `${c.kind}, ${fmtDay(c.date)}, ${c.hasTime ? fmtT(c.date) + (c.end ? ' to ' + fmtT(c.end) : '') : 'all day'}` : 'nothing';
const asChat = (msg) => `19/10/26, 9:00 pm - Prof. Kulkarni: ${msg}`;

console.log('\n1. Reference messages (sent Mon 19 Oct 2026, 9 pm)');
const CASES = [
  ['Extra lecture on Wednesday, 21st of October, 10 to 12', 'lec, Wed 21 Oct, 10:00 to 12:00'],
  ['Extra lecture on Wednesday 21st Oct 10-12 in room 304', 'lec, Wed 21 Oct, 10:00 to 12:00'],
  ['DBMS practical file submission on 23/10 between 2-4', 'sub, Fri 23 Oct, 14:00 to 16:00'],
  ['Unit test 2 on Friday 11:30 am', 'exam, Fri 23 Oct, 11:30'],
  ['lecture shifted to tomorrow 3 to 5', 'lec, Tue 20 Oct, 15:00 to 17:00'],
  ['Dear students, assignment 4 last date is 28th oct. Late submissions not accepted.', 'sub, Wed 28 Oct, all day', 'assignment 4 last date'],
  ['viva on 3/11 from 10.30 to 1', 'exam, Tue 3 Nov, 10:30 to 13:00'],
  ['No lecture on Monday, holiday', 'lec, Mon 26 Oct, all day'],
  ['Journal submission last date 28th Oct before 4 pm', 'sub, Wed 28 Oct, 16:00'],
  ['ok thanks', 'nothing'],
];
for (const [msg, want, titleStart] of CASES) {
  const items = P.extractDeadlines(asChat(msg), NOW);
  const got = items.length > 1 ? `${items.length} items` : describe(items[0]);
  check(`"${msg}" -> ${want}`, got === want, got);
  if (titleStart) check(`  title starts "${titleStart}"`, !!items[0] && items[0].title.startsWith(titleStart), items[0] && items[0].title);
}

console.log('\n2. WhatsApp layouts');
for (const file of ['android.txt', 'iphone.txt', 'web-copy.txt', '24-hour.txt']) {
  const raw = fs.readFileSync(path.join(FIX, file), 'utf8');
  const { msgs, recognised } = P.splitMessages(raw);
  const teacher = msgs.find(m => m.who === 'Prof. Kulkarni');
  check(`${file}: recognised at least 2 message lines`, recognised >= 2, String(recognised));
  check(`${file}: sender read`, !!teacher, msgs.map(m => JSON.stringify(m.who)).join(', '));
  check(`${file}: sent date is 19 Oct 2026, 9:00 pm`, !!teacher && teacher.sent.getTime() === new Date(2026, 9, 19, 21, 0).getTime(), teacher && String(teacher.sent));
  const lines = teacher ? teacher.text.trim().split('\n') : [];
  check(`${file}: multi-line message kept together (3 lines)`, lines.length === 3 && lines[2].startsWith('Bring the printed copy'), JSON.stringify(lines));
  const { items, stats } = P.scanChat(raw, NOW);
  check(`${file}: "ok thanks" and media lines counted as ignored`, stats.ignored >= 1 && stats.ignored === stats.messages - 1, JSON.stringify(stats));
  check(`${file}: finds the submission only`, items.length === 1 && describe(items[0]) === 'sub, Fri 23 Oct, 14:00 to 16:00', items.map(describe).join(' | '));
  check(`${file}: who is kept on the candidate`, items[0] && items[0].who === 'Prof. Kulkarni');
}

console.log('\n3. Chat details');
{
  const us = ['10/19/26, 9:00 pm - A: hello', '10/25/26, 9:00 pm - A: Quiz on 10/28'].join('\n');
  const { dayFirst } = P.splitMessages(us);
  check('MM/DD chat is detected', dayFirst === false);
  const items = P.extractDeadlines(us, NOW);
  check('MM/DD chat reads 10/28 as 28 Oct', items[0] && fmtDay(items[0].date) === 'Wed 28 Oct', items.map(describe).join(' | '));

  const india = ['03/10/26, 9:00 pm - A: hello', '19/10/26, 9:00 pm - A: Quiz on 3/11'].join('\n');
  check('DD/MM is the default', P.splitMessages(india).dayFirst === true);

  const repeat = [
    '18/10/26, 9:00 pm - Prof: Reminder: assignment 4 last date is 28th oct.',
    '19/10/26, 9:00 pm - Prof: Assignment 4 last date is 28th oct.',
  ].join('\n');
  const r = P.extractDeadlines(repeat, NOW);
  check('Repeated reminder collapses into one (latest kept)', r.length === 1 && r[0].sent.getDate() === 19, r.length + ' items');

  const rel = '17/10/26, 9:00 pm - Prof: Quiz tomorrow at 10:30';
  const q = P.extractDeadlines(rel, NOW)[0];
  check('"tomorrow" is relative to the sent date, not today', q && fmtDay(q.date) === 'Sun 18 Oct', describe(q));

  const sys = '19/10/26, 9:00 pm - Prof: This message was deleted';
  check('Deleted message is skipped', P.extractDeadlines(sys, NOW).length === 0);

  check('shortTitle strips greetings', P.shortTitle('Good morning all, Notice: UT-2 timetable is out') === 'UT-2 timetable is out', P.shortTitle('Good morning all, Notice: UT-2 timetable is out'));
  check('shortTitle caps at 80 chars', P.shortTitle('Submission '.repeat(20)).length <= 80);
  check('Links are replaced in the kept text', P.extractDeadlines(asChat('Assignment due 28th Oct https://x.y/z'), NOW)[0].text.includes('[link]'));
  check('Every candidate has an id', P.extractDeadlines(asChat('Quiz on 28th oct'), NOW).every(c => typeof c.id === 'string' && c.id));
}

console.log('\n4. Task fields');
{
  const [lec] = P.extractDeadlines(asChat('Extra lecture on Wednesday 21st Oct 10-12 in room 304'), NOW);
  const f = P.candidateToTaskFields(lec);
  check('lecture -> general task, due 2026-10-21, 10:00 to 12:00, source whatsapp',
    f.taskType === 'general' && f.dueDate === '2026-10-21' && f.startTime === '10:00' && f.endTime === '12:00' && f.source === 'whatsapp', JSON.stringify(f));
  const [sub] = P.extractDeadlines(asChat('Dear students, assignment 4 last date is 28th oct. ' + 'x'.repeat(400)), NOW);
  const g = P.candidateToTaskFields(sub);
  check('submission -> assignment, all day (no time fields)', g.taskType === 'assignment' && !('startTime' in g) && !('endTime' in g), JSON.stringify(g).slice(0, 120));
  check('original message trimmed to 300 chars', g.description.length === 300);
  check('exam -> exam, presentation -> project', P.candidateToTaskFields({ kind: 'exam', date: NOW, title: 't' }).taskType === 'exam'
    && P.candidateToTaskFields({ kind: 'pres', date: NOW, title: 't' }).taskType === 'project');
}

console.log('\n5. Calendar export');
{
  const items = P.extractDeadlines([
    asChat('Extra lecture on Wednesday 21st Oct 10-12 in room 304'),
    asChat('Dear students, assignment 4 last date is 28th oct, no extensions; okay?'),
  ].join('\n'), NOW);
  const ics = P.buildIcs(items, NOW);
  check('one VEVENT per item', (ics.match(/BEGIN:VEVENT/g) || []).length === 2);
  check('timed event uses TZID Asia/Kolkata', ics.includes('DTSTART;TZID=Asia/Kolkata:20261021T100000') && ics.includes('DTEND;TZID=Asia/Kolkata:20261021T120000'));
  check('all-day event uses VALUE=DATE', ics.includes('DTSTART;VALUE=DATE:20261028') && ics.includes('DTEND;VALUE=DATE:20261029'));
  check('text is escaped', ics.includes('\\,') && ics.includes('\\;'));
  check('CRLF line endings, no line over 75 octets', ics.split('\r\n').every(l => Buffer.byteLength(l) <= 75) && !/[^\r]\n/.test(ics));
}

console.log('\n6. Privacy and worker');
{
  check('parser makes no network or storage calls', !/\b(fetch|XMLHttpRequest|localStorage|indexedDB|sendBeacon|console\.)/.test(src));
  const worker = fs.readFileSync(path.join(ROOT, 'deadline-import-worker.js'), 'utf8');
  check('worker imports scanChat from deadline-import.js', /import\s*\{\s*scanChat\s*\}\s*from\s*'\.\/deadline-import\.js'/.test(worker));
  check('worker makes no network or storage calls', !/\b(fetch|XMLHttpRequest|localStorage|indexedDB|sendBeacon|console\.)/.test(worker));
}

console.log('\n7. Speed');
{
  const samples = [
    'ok thanks', 'Extra lecture on Wednesday 21st Oct 10-12 in room 304', 'anyone has the notes?',
    'DBMS practical file submission on 23/10 between 2-4', 'Unit test 2 on Friday 11:30 am', 'lol',
    'Dear students, assignment 4 last date is 28th oct. Late submissions not accepted.', 'see you tomorrow',
  ];
  const lines = [];
  let t = new Date(2026, 6, 1, 8, 0);
  while (lines.length < 5000) {
    const i = lines.length;
    t = new Date(t.getTime() + 37 * 60 * 1000);
    const h = t.getHours(), hh = h % 12 || 12, ap = h < 12 ? 'am' : 'pm';
    const d = `${String(t.getDate()).padStart(2, '0')}/${String(t.getMonth() + 1).padStart(2, '0')}/26`;
    lines.push(`${d}, ${hh}:${String(t.getMinutes()).padStart(2, '0')} ${ap} - Student ${i % 40}: ${samples[i % samples.length]}`);
    if (i % 10 === 0) lines.push('and one more line of the same message');
  }
  const raw = lines.slice(0, 5000).join('\n');
  P.scanChat(raw, NOW); // warm up
  const t0 = performance.now();
  const res = P.scanChat(raw, NOW);
  const ms = performance.now() - t0;
  check(`5,000-line chat parses in under 300 ms (${ms.toFixed(1)} ms, ${res.items.length} found)`, ms < 300 && res.items.length > 0);
}

console.log('\n8. Task schema (sanitizeTask in app.js)');
{
  const appSrc = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const fnSrc = appSrc.match(/const VALID_TASK_TYPES[\s\S]*?\nfunction sanitizeTask\(t\) \{[\s\S]*?\n\}\n/)[0];
  const capsSrc = appSrc.match(/\/\/ ── Size caps[\s\S]*?\n\n/)[0];
  const sanitizeTask = new Function(`const todayStr = () => '2026-10-20';\n${capsSrc}${fnSrc}\nreturn sanitizeTask;`)();
  const old = { id: 'c-1', subject: 'DBMS', code: 'CS301', title: 'Lab 3', taskType: 'lab', dueDate: '2026-10-22', priority: 'high', status: 'pending', marks: 5 };
  const oldOut = sanitizeTask(old);
  check('an existing task keeps exactly its old keys', JSON.stringify(Object.keys(oldOut)) === JSON.stringify(['id', 'subject', 'code', 'title', 'taskType', 'noDeadline', 'description', 'dueDate', 'priority', 'status', 'marks', 'isCustom']), Object.keys(oldOut).join(','));
  const wa = sanitizeTask({ ...old, source: 'whatsapp', startTime: '10:00', endTime: '12:00' });
  check('source, startTime and endTime survive a save', wa.source === 'whatsapp' && wa.startTime === '10:00' && wa.endTime === '12:00');
  const bad = sanitizeTask({ ...old, source: 'evil', startTime: '25:00', endTime: '09:00' });
  check('unknown source and invalid times are dropped', !('source' in bad) && !('startTime' in bad) && !('endTime' in bad));
  const backwards = sanitizeTask({ ...old, startTime: '14:00', endTime: '13:00' });
  check('end time before start is dropped, start kept', backwards.startTime === '14:00' && !('endTime' in backwards));
  const ongoing = sanitizeTask({ ...old, taskType: 'mission', dueDate: '', startTime: '10:00' });
  check('no-deadline tasks never carry a time', !('startTime' in ongoing));
}

console.log('\n9. Share target and offline');
{
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const st = manifest.share_target || {};
  check('manifest share_target posts multipart to ./share-target', st.action === './share-target' && st.method === 'POST' && st.enctype === 'multipart/form-data');
  const accept = (st.params && st.params.files && st.params.files[0] && st.params.files[0].accept) || [];
  check('share_target accepts text/plain and zip files plus text', accept.includes('text/plain') && accept.includes('application/zip') && st.params.text === 'text');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  check('sw.js handles POST /share-target before the GET-only guard', sw.indexOf("endsWith('/share-target')") > -1 && sw.indexOf("endsWith('/share-target')") < sw.indexOf("if (e.request.method !== 'GET') return;"));
  const shareBlock = sw.slice(sw.indexOf('let pendingShare'), sw.indexOf("self.addEventListener('fetch'"));
  check('shared chat is never written to the Cache API or storage', !/caches\.|cache\.put|indexedDB|localStorage/.test(shareBlock));
  // v231: these load lazily and are cached on first use (not at install) so the first visit downloads less.
  // The parser itself (~8 KB gzip) is precached with whatsapp-import.js so a first paste works offline.
  const precacheList = sw.slice(sw.indexOf('PRECACHE_ASSETS = ['), sw.indexOf('];', sw.indexOf('PRECACHE_ASSETS = [')));
  check('sw.js precaches the parser so the first paste works offline', precacheList.includes('deadline-import.js'));
  for (const f of ['deadline-import-worker.js', 'vendor/jszip.min.js']) {
    check(`sw.js leaves ${f} to be cached on first use`, !precacheList.includes(f));
  }
  check('sw.js network-first branch caches .js files on first use', /\.js/.test(sw.slice(sw.indexOf("addEventListener('fetch'"))) && sw.includes('cache.put(e.request, clone)'));
  check('vendored JSZip is present', fs.existsSync(path.join(ROOT, 'vendor', 'jszip.min.js')));
  const appSrc = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const waBlock = fs.readFileSync(path.join(ROOT, 'whatsapp-import.js'), 'utf8');
  check('import screen never stores, sends or logs the chat', !/localStorage|safeSetStorage|indexedDB|fetch\(|sendBeacon|console\./.test(waBlock));
  check('import saves through saveCustomTasks()', /saveCustomTasks\(\)/.test(waBlock));
  check('no em dashes in import UI copy', !/—/.test(waBlock.replace(/^\s*\/\/.*$/gm, '')));
}

console.log('\n10. Plain pasted text (a circular, no WhatsApp timestamps)');
{
  const circ = 'Circular: Exam form last date is 30/10/2026 at the accounts office.\nFee receipt must be attached.';
  const r = P.scanChat(circ, NOW);
  check('plain text is flagged plain with 0 chat headers', r.stats.plain === true && r.stats.recognised === 0);
  check('plain circular: one deadline, 30 Oct, a form deadline (not an exam)', r.items.length === 1 && fmtDay(r.items[0].date) === 'Fri 30 Oct' && r.items[0].kind === 'sub', JSON.stringify(r.items.map(describe)));
  check('"Exam on 5 Nov" is still an exam', P.scanChat('Mid-sem exam on 5 Nov at 10 am', NOW).items[0]?.kind === 'exam');
  const list = P.scanChat('Unit test 1 on 26 Oct\nUnit test 2 on 2 Nov\n\nPlease carry your ID card.', NOW);
  check('lines that each carry a date become one row each', list.items.length === 2 && list.items.map(i => fmtDay(i.date)).join('|') === 'Mon 26 Oct|Mon 2 Nov', list.items.map(describe).join(' ; '));
  const none = P.scanChat('Please keep your ID cards with you.', NOW);
  check('plain text with no date: no rows, no error', none.items.length === 0 && none.stats.plain === true);
  const chat = P.scanChat(asChat('Submit the DBMS journal by 25 Oct') + '\n' + asChat('ok'), NOW);
  check('a WhatsApp export is not treated as plain', chat.stats.plain === false && chat.stats.recognised === 2);
  const one = P.scanChat(asChat('Submit the DBMS journal by 25 Oct'), NOW);
  check('a single timestamped message is read as a chat, with its deadline', one.stats.plain === false && one.stats.recognised === 1 && one.items.length === 1 && fmtDay(one.items[0].date) === 'Sun 25 Oct');
  const appSrc2 = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'whatsapp-import.js'), 'utf8');
  check('app lets plain text through but still needs 2 headers for chats', /recognised < 2 && !result\.stats\.plain/.test(appSrc2));
  check('app accepts 1 header only when that message has a deadline', /recognised === 1 && result\.items\.length > 0/.test(appSrc2));
  check('app leaves unsure rows unticked', /waMidnight\(c\.date\) >= today && !c\.unsure/.test(appSrc2));

  // Date with no deadline word: plain text only, as an unsure Notice.
  const bare = P.scanChat('Circular\nThe college will remain closed on 2/11/2026 on account of the annual function.', NOW);
  check('plain: a dated circular with no keyword becomes an unsure Notice', bare.items.length === 1 && bare.items[0].kind === 'oth' && bare.items[0].unsure === true && fmtDay(bare.items[0].date) === 'Mon 2 Nov', JSON.stringify(bare.items.map(describe)));
  check('plain: keyword rows are not marked unsure', r.items[0].unsure === undefined);
  check('plain: a weekday alone with no keyword gives no row', P.scanChat('See you all on Monday.', NOW).items.length === 0);
  check('plain: "tomorrow" alone with no keyword gives no row', P.scanChat('Bring your ID cards tomorrow.', NOW).items.length === 0);
  check('plain: a range or decimal with no keyword gives no row', P.scanChat('Read chapters 3-5 before class.\n\nThe cut-off is 7.5 CGPA.', NOW).items.length === 0);
  const dashed = P.scanChat('The college will remain closed on 2-11-2026.', NOW);
  check('plain: a dashed date with a year still gives a Notice', dashed.items.length === 1 && dashed.items[0].unsure === true && fmtDay(dashed.items[0].date) === 'Mon 2 Nov');
  const bareChat = P.scanChat(asChat('The college will remain closed on 2/11/2026 on account of the annual function.') + '\n' + asChat('ok'), NOW);
  check('chat: the same keyword-less message still gives no row', bareChat.items.length === 0);

  // MM/DD in pasted text when the date can only be read that way.
  const us = P.scanChat('Assignment due 11/30/2026', NOW);
  check('plain: 11/30/2026 is read as 30 Nov', us.items.length === 1 && fmtDay(us.items[0].date) === 'Mon 30 Nov', JSON.stringify(us.items.map(describe)));
  const amb = P.scanChat('Assignment due 05/11/2026', NOW);
  check('plain: ambiguous 05/11/2026 stays day first (5 Nov)', amb.items.length === 1 && fmtDay(amb.items[0].date) === 'Thu 5 Nov', JSON.stringify(amb.items.map(describe)));
  const usList = P.scanChat('Journal due 10/28/2026\nReport due 11/30/2026', NOW);
  check('plain: lines with MM/DD dates still split one row each', usList.items.length === 2 && usList.items.map(i => fmtDay(i.date)).join('|') === 'Wed 28 Oct|Mon 30 Nov', usList.items.map(describe).join(' ; '));
  const usChat = P.scanChat(asChat('Assignment due 11/30/2026') + '\n' + asChat('ok'), NOW);
  check('chat: DD/MM chat headers still drop an impossible 11/30 (unchanged)', usChat.items.length === 0, JSON.stringify(usChat.items.map(describe)));
  // Two deadlines in one line: each sentence with its own date is its own row (Gemini report, 2026-12-05).
  const two = P.scanChat('DBMS assignment 3 submission by Dec 15 11:59pm. Also OS viva on Monday.', NOW);
  check('plain: two dated sentences give two rows with their own kinds', two.items.length === 2 && two.items.map(i => i.kind).sort().join('|') === 'exam|sub', two.items.map(describe).join(' ; '));
  const twoChat = P.scanChat(asChat('DBMS assignment 3 submission by Dec 15 11:59pm. Also OS viva on Monday.'), NOW);
  check('chat: the same message splits too', twoChat.items.length === 2, twoChat.items.map(describe).join(' ; '));
  const oneDate = P.scanChat(asChat('Submit the journal to Prof. A. Sharma by Friday. Bring it signed.'), NOW);
  check('chat: sentences without their own date stay one row', oneDate.items.length === 1, oneDate.items.map(describe).join(' ; '));
  // Tasks quick-add: the date read into Due Date leaves the title (#513).
  const clean = (s) => { const hit = P.findDateMatch(P.findTimes(s).masked, NOW); return hit ? P.titleWithoutDate(s, hit.spans) : s; };
  const TITLES = [
    ['CN quiz tomorrow', 'CN quiz'],
    ['CN quiz on 13 Nov', 'CN quiz'],
    ['WD assignment 2 by 13 Nov', 'WD assignment 2'],
    ['Lab report due Friday', 'Lab report'],
    ['Lab report is due on Friday', 'Lab report'],
    ['Submit journal 21/10 to Prof. More', 'Submit journal to Prof. More'],
    ['Extra lecture on Wednesday 21st Oct', 'Extra lecture'],
    ['DBMS viva day after tomorrow', 'DBMS viva'],
    ['Unit 3-4 notes by Friday', 'Unit 3-4 notes'],
    ['tomorrow', 'tomorrow'],
  ];
  TITLES.forEach(([s, want]) => { const got = clean(s); check(`quick-add title: "${s}" -> "${want}"`, got === want, got); });
  check('findDate still returns the same date as findDateMatch', P.findDate('quiz on 13 nov', NOW).getTime() === P.findDateMatch('quiz on 13 nov', NOW).date.getTime());
  check('findDate without the flag keeps DD/MM only', P.findDate('due 11/30/2026', NOW, true) === null);
  check('the empty Tasks page and the sheet say "Paste a message or circular"; the link under the add bar says what it gets', (appSrc2.match(/Paste a message or circular/g) || []).length >= 2 && />Get deadlines from a message</.test(appSrc2) && !/Paste from WhatsApp|>From WhatsApp</.test(appSrc2));
  // The import screen's promise must match what is saved: the chat itself is
  // never uploaded, but each added deadline keeps its message (description)
  // and syncs like any task, so the screen must say so.
  const lead = (appSrc2.match(/<p class="wa-lead">([^<]*)<\/p>/) || [])[1] || '';
  const keepsMessage = P.candidateToTaskFields({ kind: 'sub', date: NOW, title: 't', text: 'Submit lab record by Friday' }).description === 'Submit lab record by Friday';
  check('import screen says added deadlines keep their message and sync', keepsMessage && /never uploaded/.test(lead) && /each with its message/.test(lead) && /sync/.test(lead), lead);
}

console.log('\n11. Written AM/PM after "at" or "by" (pre-rollout review, 11 Dec 2026)');
{
  // "at 5:00 PM" used to be read as 05:00: "at H:MM" matched before the
  // am/pm pattern and dropped the meridiem. Clock: 11 Dec 2026, IST.
  const DEC11 = new Date(2026, 11, 11, 10, 0);
  const one = (s) => { const it = P.extractDeadlines(s, DEC11); return it.length === 1 ? describe(it[0]) : `${it.length} items: ${it.map(describe).join(' | ')}`; };
  const TIMES = [
    ['Submit the CN journal by Monday, 14 December 2026 at 9:30 AM.', 'sub, Mon 14 Dec, 09:30'],
    ['Submit maths tutorial by Wednesday, 16 December 2026 at 5:00 PM.', 'sub, Wed 16 Dec, 17:00'],
    ['Submit the report on 16 December 2026 at 12:00 AM.', 'sub, Wed 16 Dec, 00:00'],
    ['Submit the report on 16 December 2026 at 12:00 PM.', 'sub, Wed 16 Dec, 12:00'],
    ['Submit the report on 16 December 2026 at 17:00.', 'sub, Wed 16 Dec, 17:00'],
    ['Submit the report by 5:00pm on 16 December 2026.', 'sub, Wed 16 Dec, 17:00'],
    ['Submit the report by 16 December 2026.', 'sub, Wed 16 Dec, all day'],
  ];
  TIMES.forEach(([s, want]) => { const got = one(s); check(`"${s}" -> ${want}`, got === want, got); });

  const GROUP = [
    'SY AI&DS class group',
    'Please submit the Computer Networks lab journal by Monday, 14 December 2026 at 9:30 AM. Bring your signed practical sheets.',
    'DBMS assignment deadline extended from 15 December 2026 to Thursday, 17 December 2026 at 5:00 PM. Submit on the college portal.',
    'Okay ma’am, thank you!',
  ].join('\n');
  const items = P.extractDeadlines(GROUP, DEC11);
  const got = items.map(describe).join(' | ');
  check('group message: CN Mon 14 Dec 9:30 AM, DBMS new date Thu 17 Dec 5:00 PM', got === 'sub, Mon 14 Dec, 09:30 | sub, Thu 17 Dec, 17:00', got);
  const dbms = items.find(i => /DBMS/.test(i.text));
  const f = dbms && P.candidateToTaskFields(dbms);
  check('DBMS task fields: dueDate 2026-12-17, startTime 17:00, original notice kept', !!f && f.dueDate === '2026-12-17' && f.startTime === '17:00' && /extended from 15 December 2026/.test(f.description), JSON.stringify(f));
}

console.log('\n12. Changed dates, day ranges and edited messages (review, 17 Dec 2026)');
{
  // Messages sent Thu 17 Dec 2026, 9:15 am, in a chat and pasted as plain text.
  const DEC17 = new Date(2026, 11, 17, 10, 0);
  const chat17 = (msg) => `17/12/26, 9:15 am - Prof: ${msg}`;
  const one = (s) => { const it = P.extractDeadlines(s, DEC17); return it.length === 1 ? describe(it[0]) : `${it.length} items: ${it.map(describe).join(' | ')}`; };
  const CHANGES = [
    // The new date wins when a message moves a deadline.
    ['Submission deadline extended from 18 Dec to 22 Dec', 'sub, Tue 22 Dec, all day'],
    ['Submission deadline 20/12 (extended till 24/12)', 'sub, Thu 24 Dec, all day'],
    ['CN viva postponed from 19/12 to 23/12', 'exam, Wed 23 Dec, all day'],
    ['Test on 23/12 not 22/12', 'exam, Wed 23 Dec, all day'],
    // Without a change word the first date stays.
    ['Exams from 12 Jan to 14 Jan', 'exam, Tue 12 Jan, all day'],
    // A day range before a month is a date range, not a time; the first day is the due date.
    ['Mid sem exams from 12-14 Jan', 'exam, Tue 12 Jan, all day'],
    ['Mid sem exams from 12–14 Jan', 'exam, Tue 12 Jan, all day'],
    ['Exams 12th to 14th Jan', 'exam, Tue 12 Jan, all day'],
    ['Viva will be held on 22nd and 23rd December', 'exam, Tue 22 Dec, all day'],
    // "on 15th Dec" is 15 December, not the 15th of next month.
    ['Unit test on 15th Dec', 'exam, Tue 15 Dec, all day'],
    ['Submit OS journal by 15th', 'sub, Fri 15 Jan, all day'],
    // "in N days" counts from the day the message was sent.
    ['Assignment due in 2 days', 'sub, Sat 19 Dec, all day'],
    ['Submit the report within 3 days', 'sub, Sun 20 Dec, all day'],
    // Times next to a slash date stay times when they really are times.
    ['DBMS practical file submission on 23/12 between 2-4', 'sub, Wed 23 Dec, 14:00 to 16:00'],
  ];
  CHANGES.forEach(([s, want]) => {
    check(`chat: "${s}" -> ${want}`, one(chat17(s)) === want, one(chat17(s)));
    check(`plain: "${s}" -> ${want}`, one(s) === want, one(s));
  });

  // WhatsApp adds "<This message was edited>" to edited messages in exports.
  const edited = P.extractDeadlines(chat17('Assignment due 21/12 <This message was edited>'), DEC17)[0];
  check('edited marker left out of title and text', !!edited && !/edited/i.test(edited.title + edited.text), edited && edited.title);
  const editedLink = P.extractLinks(chat17('Notes https://drive.google.com/file/d/abc <This message was edited>'))[0];
  check('edited marker left out of link context', !!editedLink && !/edited/i.test(editedLink.context), editedLink && editedLink.context);
}

console.log('\n13. Moved deadlines, end of day and polls (17 Dec 2026)');
{
  const DEC17 = new Date(2026, 11, 17, 10, 0);
  const at = (hm, msg) => `17/12/26, ${hm} - Prof: ${msg}`;
  // A later message moves a deadline: the earlier row is marked, not removed.
  const moved = P.extractDeadlines([
    at('9:00 am', 'DBMS assignment 3 due 20/12'),
    at('9:05 am', 'OS journal due 20/12'),
    at('6:00 pm', 'DBMS assignment 3 deadline extended to 24/12'),
  ].join('\n'), DEC17);
  const old = moved.find(i => /due 20\/12/.test(i.text) && /DBMS/.test(i.text));
  const os = moved.find(i => /OS journal/.test(i.text));
  const neu = moved.find(i => /extended/.test(i.text));
  check('three rows kept', moved.length === 3, moved.map(describe).join(' | '));
  check('old DBMS row says it moved to Thu 24 Dec', !!old && !!old.movedTo && fmtDay(old.movedTo) === 'Thu 24 Dec', old && String(old.movedTo));
  check('OS row (other subject) is not marked', !!os && !os.movedTo);
  check('new DBMS row is not marked', !!neu && !neu.movedTo);
  // A different assignment number of the same subject is a different deadline.
  const other = P.extractDeadlines([at('9:00 am', 'DBMS assignment 2 due 20/12'), at('6:00 pm', 'DBMS assignment 3 deadline extended to 24/12')].join('\n'), DEC17);
  check('assignment 2 not marked by a change to assignment 3', other.every(i => !i.movedTo), other.map(i => i.title + ':' + !!i.movedTo).join(' | '));
  // A move only looks backwards: a later message is never marked by an earlier one.
  const order = P.extractDeadlines([at('9:00 am', 'CN viva postponed to 23/12'), at('6:00 pm', 'CN viva on 28/12')].join('\n'), DEC17);
  check('a later message is not marked by an earlier move', order.every(i => !i.movedTo), order.map(describe).join(' | '));
  // Pasted text: order in the paste decides.
  const pasted = P.extractDeadlines('CN viva on 19/12\n\nCN viva postponed from 19/12 to 23/12', DEC17);
  check('pasted: earlier CN viva marked moved to Wed 23 Dec', pasted.some(i => i.movedTo && fmtDay(i.movedTo) === 'Wed 23 Dec'), pasted.map(describe).join(' | '));

  // End of day, midnight and noon get a time.
  const one = (s) => { const it = P.extractDeadlines(s, DEC17); return it.length === 1 ? describe(it[0]) : `${it.length} items: ${it.map(describe).join(' | ')}`; };
  [
    ['Assignment due tomorrow EOD', 'sub, Fri 18 Dec, 23:59'],
    ['Submit the report by end of day on 21/12', 'sub, Mon 21 Dec, 23:59'],
    ['Report submission 21/12 by midnight', 'sub, Mon 21 Dec, 23:59'],
    ['Journal submission 21/12 by noon', 'sub, Mon 21 Dec, 12:00'],
    ['Submit by EOD', 'sub, Thu 17 Dec, 23:59'],
  ].forEach(([s, want]) => check(`"${s}" -> ${want}`, one(s) === want, one(s)));

  // WhatsApp polls are votes, not deadlines.
  const poll = P.extractDeadlines(at('9:00 am', 'POLL:\nWhen should the test be?\nOPTION: Test on Monday (3 votes)\nOPTION: Test on 23/12 (5 votes)'), DEC17);
  check('poll options are skipped', poll.length === 0, poll.map(describe).join(' | '));
}

console.log('\n14. Heavy review: more date and time styles, lists, cancels, numbers (17 Dec 2026)');
{
  const DEC17 = new Date(2026, 11, 17, 10, 0);
  const chat17 = (msg) => `17/12/26, 9:15 am - Prof: ${msg}`;
  const one = (s) => { const it = P.extractDeadlines(s, DEC17); return it.length === 1 ? describe(it[0]) + (it[0].unsure ? ' (unsure)' : '') + (it[0].cancelled ? ' (cancelled)' : '') : `${it.length} items: ${it.map(describe).join(' | ')}`; };
  const BOTH = [
    ['Submission by 21-Dec-2026', 'sub, Mon 21 Dec, all day'],
    ['Assignment due on 2026-12-21', 'sub, Mon 21 Dec, all day'],
    ['Exam on Tues', 'exam, Tue 22 Dec, all day'],
    ['Submission on Thurs', 'sub, Thu 24 Dec, all day'],
    ['Practical exam 22 tarikh ko hai', 'exam, Tue 22 Dec, all day'],
    ['Assignment deadline: 21st Dec, 23:59', 'sub, Mon 21 Dec, 23:59'],
    ['Report submission till 6 today', 'sub, Thu 17 Dec, 18:00'],
    ['Submit report till 11 tonight', 'sub, Thu 17 Dec, 23:00'],
    ['Quizzes on 21/12', 'exam, Mon 21 Dec, all day'],
    // A cancelled exam or submission is shown, but starts unticked.
    ['Tomorrow\'s test is cancelled', 'exam, Fri 18 Dec, all day (cancelled)'],
    // Numbers that are not dates.
    ['Only 2-3 pages for the assignment', '0 items: '],
    ['Section 3.2 for quiz', '0 items: '],
    ['Version 1.2.3 of the report', '0 items: '],
    ['Test syllabus: unit 1-3', '0 items: '],
    ['Read pages 12-14 for test', '0 items: '],
  ];
  BOTH.forEach(([s, want]) => {
    check(`chat: "${s}" -> ${want}`, one(chat17(s)) === want, one(chat17(s)));
    check(`plain: "${s}" -> ${want}`, one(s) === want, one(s));
  });
  // Still a time: "at 10.30", and a real "-" date with a year.
  check('"Test at 10.30 on 21/12" keeps its time', one(chat17('Test at 10.30 on 21/12')) === 'exam, Mon 21 Dec, 10:30', one(chat17('Test at 10.30 on 21/12')));
  check('"Exam on 5-1-2027" is a date', one(chat17('Exam on 5-1-2027')) === 'exam, Tue 5 Jan, all day', one(chat17('Exam on 5-1-2027')));

  // A changed date over two lines stays one message: the new date wins.
  check('two-line "extended till" keeps the new date', one(chat17('Assignment due 20/12\n(extended till 24/12)')) === 'sub, Thu 24 Dec, all day', one(chat17('Assignment due 20/12\n(extended till 24/12)')));
  check('two-line "now extended to" keeps the new date', one(chat17('DBMS assignment deadline was 20/12\nNow extended to 24/12')) === 'sub, Thu 24 Dec, all day', one(chat17('DBMS assignment deadline was 20/12\nNow extended to 24/12')));
  // A list under a heading: one row per line, the heading gives the type.
  const LIST = 'Submissions:\n1. DBMS - 21/12\n2. OS - 23/12\n3. CN - 24/12';
  for (const [label, raw] of [['chat', chat17(LIST)], ['plain', LIST]]) {
    const it = P.extractDeadlines(raw, DEC17);
    const got = it.map(i => `${describe(i)}${i.unsure ? ' (unsure)' : ''} "${i.title}"`).join(' | ');
    check(`${label}: list gives three submissions`, got === 'sub, Mon 21 Dec, all day "DBMS - 21/12" | sub, Wed 23 Dec, all day "OS - 23/12" | sub, Thu 24 Dec, all day "CN - 24/12"', got);
  }
}

console.log('\n15. A realistic class group (fixtures/deadline-import/class-group-dec.txt)');
{
  const r = P.scanChat(fs.readFileSync(path.join(FIX, 'class-group-dec.txt'), 'utf8'), new Date(2026, 11, 17, 10, 0));
  const rows = r.items.map(i => `${describe(i)}${i.movedTo ? ` moved to ${fmtDay(i.movedTo)}` : ''}${i.mayHaveMoved ? ` may have moved to ${fmtDay(i.mayHaveMoved)}` : ''}${i.cancelled ? ' cancelled' : ''}${i.dayCheck ? ` check or ${fmtDay(i.altDate)}` : ''}: ${i.title}`);
  const WANT = [
    'exam, Wed 16 Dec, all day cancelled: Tomorrow\'s OS quiz is cancelled',
    'sub, Thu 17 Dec, all day moved to Mon 21 Dec: OS journal submission on Thurs',
    'exam, Thu 17 Dec, all day check or Tue 15 Dec: Kal DBMS practical exam hai',
    'pres, Fri 18 Dec, all day check or Fri 25 Dec: CN presentation next Friday',
    'exam, Sat 19 Dec, 10:00 to 13:00 moved to Wed 23 Dec: CN viva on 19/12 from 10 to 1',
    'sub, Sun 20 Dec, 17:00 moved to Thu 24 Dec: DBMS assignment 3 due 20/12 by 5 pm',
    'sub, Mon 21 Dec, all day: Journal submission extended to Monday',
    'sub, Tue 22 Dec, all day: CN - 22/12',
    'exam, Tue 22 Dec, all day: Practical exam 22 tarikh ko hai',
    'sub, Wed 23 Dec, all day: SE - 23/12',
    'exam, Wed 23 Dec, all day: CN viva postponed from 19/12 to 23/12',
    'sub, Thu 24 Dec, all day: DBMS assignment 3 deadline extended to 24/12',
    'exam, Tue 12 Jan, all day: Mid sem exams from 12-14 Jan',
  ];
  check(`${WANT.length} rows, in order`, rows.length === WANT.length, rows.join(' | '));
  WANT.forEach((w, i) => check(w, rows[i] === w, rows[i]));
  check('poll, chatter, media and page numbers give no rows', !rows.some(x => /POLL|pages|ok sir|Media/i.test(x)));
  check('the Drive link is still found', r.links.length === 1 && r.links[0].kind === 'drive');
}

console.log('\n16. Uncertain reads are shown, never saved silently (17 Dec 2026)');
{
  const DEC17 = new Date(2026, 11, 17, 10, 0); // a Thursday
  const chat17 = (msg) => `17/12/26, 9:15 am - Prof: ${msg}`;
  const one = (s) => { const it = P.extractDeadlines(s, DEC17); return it.length === 1 ? describe(it[0]) : `${it.length} items: ${it.map(describe).join(' | ')}`; };

  // Dotted dates after by/till: read as a date when nothing else in the text is one.
  [
    ['Submit by 21.12', 'sub, Mon 21 Dec, all day'],
    ['Submit by 25.12', 'sub, Fri 25 Dec, all day'],
    ['Submit by 10.12', 'sub, Thu 10 Dec, all day'],
    ['Submit at 10.10 on 21/12', 'sub, Mon 21 Dec, 10:10'],
    ['Submit by 10.30 on 21/12', 'sub, Mon 21 Dec, 10:30'],
  ].forEach(([s, want]) => {
    check(`chat: "${s}" -> ${want}`, one(chat17(s)) === want, one(chat17(s)));
    check(`plain: "${s}" -> ${want}`, one(s) === want, one(s));
  });
  const t25 = P.findTimes('submit by 25.12');
  check('no hour over 23 is ever a time', t25.start === null, JSON.stringify(t25.start));

  // Two-way days: the likelier date, the other one kept, flagged for a check.
  const two = (s) => { const i = P.extractDeadlines(chat17(s), DEC17); return i.length === 1 ? `${describe(i[0])}${i[0].dayCheck ? ' check' : ''}${i[0].altDate ? ' or ' + fmtDay(i[0].altDate) : ''}` : `${i.length} items`; };
  [
    ['Presentation next Friday', 'pres, Fri 18 Dec, all day check or Fri 25 Dec'],
    ['Assignment kal tak submit karna hai', 'sub, Fri 18 Dec, all day check or Wed 16 Dec'],
    ['Kal test hai', 'exam, Fri 18 Dec, all day check or Wed 16 Dec'],
    ['parso viva hai', 'exam, Sat 19 Dec, all day check or Tue 15 Dec'],
    ['kal test tha', '0 items'],
    ['Presentation this Friday', 'pres, Fri 18 Dec, all day'],
    ['Presentation on Friday', 'pres, Fri 18 Dec, all day'],
  ].forEach(([s, want]) => check(`"${s}" -> ${want}`, two(s) === want, two(s)));
  // A far "next Monday" (4 days away) is still two-way; the existing reading stays the main date.
  check('"Assignment submission next Monday" -> Mon 21 Dec, or Mon 28 Dec', two('Assignment submission next Monday') === 'sub, Mon 21 Dec, all day check or Mon 28 Dec', two('Assignment submission next Monday'));

  // Moved deadlines: only on strong evidence, and the reason is kept.
  const at = (hm, who, msg) => `17/12/26, ${hm} - ${who}: ${msg}`;
  const cg = P.extractDeadlines([at('9:00 am', 'Prof', 'Computer Graphics assignment due 20/12'), at('6:00 pm', 'Prof', 'Computer Networks assignment deadline extended to 24/12')].join('\n'), DEC17);
  check('Computer Networks change does not move Computer Graphics', cg.every(i => !i.movedTo && !i.mayHaveMoved), cg.map(i => i.title + ':' + !!i.movedTo).join(' | '));
  const db = P.extractDeadlines([at('9:00 am', 'Prof', 'DBMS assignment 3 due 20/12'), at('6:00 pm', 'Prof', 'Dear students, DBMS assignment 3 deadline extended to 24/12 due to server issue')].join('\n'), DEC17);
  const dbOld = db.find(i => /due 20\/12/.test(i.text));
  check('DBMS (shared short name) still moves', !!dbOld && !!dbOld.movedTo && fmtDay(dbOld.movedTo) === 'Thu 24 Dec', dbOld && String(dbOld.movedTo));
  check('moved row keeps the message that moved it', !!dbOld && /extended to 24\/12/.test(dbOld.movedBy || ''), dbOld && dbOld.movedBy);
  const cn2 = P.extractDeadlines([at('9:00 am', 'Prof', 'Computer Networks lab report due 20/12'), at('6:00 pm', 'Prof', 'Computer Networks lab report deadline extended to 24/12')].join('\n'), DEC17);
  check('two shared subject words still move', cn2.some(i => i.movedTo), cn2.map(i => i.title + ':' + !!i.movedTo).join(' | '));

  // A change message that names no subject.
  const solo = P.extractDeadlines([at('9:00 am', 'Prof. Rao', 'OS assignment due 18/12'), at('9:30 am', 'Prof. Mehta', 'CN assignment due 19/12'), at('6:00 pm', 'Prof. Rao', 'Assignment extended to Monday')].join('\n'), DEC17);
  const os = solo.find(i => /OS/.test(i.text)), cn = solo.find(i => /CN/.test(i.text));
  check('no subject named, one earlier row from the same teacher: it moves', !!os && !!os.movedTo && fmtDay(os.movedTo) === 'Mon 21 Dec', os && String(os.movedTo));
  check('  the other teacher\'s row is untouched', !!cn && !cn.movedTo && !cn.mayHaveMoved);
  const many = P.extractDeadlines([at('9:00 am', 'Prof', 'OS assignment due 18/12'), at('9:30 am', 'Prof', 'CN assignment due 19/12'), at('6:00 pm', 'Prof', 'Assignment extended to Monday')].join('\n'), DEC17);
  const older = many.filter(i => /due 1[89]\/12/.test(i.text));
  check('no subject named, two earlier rows: both "may have moved", neither moved', older.length === 2 && older.every(i => i.mayHaveMoved && fmtDay(i.mayHaveMoved) === 'Mon 21 Dec' && !i.movedTo), older.map(i => `${i.title}:${String(i.mayHaveMoved)}:${!!i.movedTo}`).join(' | '));

  // Nothing new reaches the saved task.
  const f = P.candidateToTaskFields(Object.assign({}, dbOld));
  check('task fields stay the same shape', JSON.stringify(Object.keys(f).sort()) === JSON.stringify(['description', 'dueDate', 'source', 'taskType', 'title']), JSON.stringify(Object.keys(f)));
}

console.log('\n17. Short name vs full name: the student\'s subject list decides (17 Dec 2026)');
{
  const DEC17 = new Date(2026, 11, 17, 10, 0);
  const at = (hm, who, msg) => `17/12/26, ${hm} - ${who}: ${msg}`;
  const SUBJECTS = [{ name: 'Computer Networks', code: 'CN' }, { name: 'Operating Systems', code: 'OS' }];
  // Same rule as waGuessLinkSubject in app.js: full name, or the code as a word.
  const guess = (t) => {
    const text = ` ${String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
    for (const x of SUBJECTS) {
      if (text.includes(` ${x.name.toLowerCase()} `)) return x.name;
      if (new RegExp(`\\s${x.code.toLowerCase()}\\s`).test(text)) return x.name;
    }
    return 'General';
  };
  const run = (lines, g = guess) => { const r = P.scanChat(lines.join('\n'), DEC17); P.resolveMoves(r.items, g); return r.items; };

  const a = run([at('9:00 am', 'Prof', 'Computer Networks assignment due 20/12'), at('6:00 pm', 'Prof', 'CN assignment extended to 24/12')]);
  const aOld = a.find(i => /due 20\/12/.test(i.text));
  check('"CN" change moves the "Computer Networks" row (same subject in the list)', !!aOld && !!aOld.movedTo && fmtDay(aOld.movedTo) === 'Thu 24 Dec', aOld && String(aOld.movedTo));
  check('  and says which message moved it', !!aOld && /CN assignment extended/.test(aOld.movedBy || ''));

  const b = run([at('9:00 am', 'Prof', 'Operating Systems assignment due 20/12'), at('6:00 pm', 'Prof', 'CN assignment extended to 24/12')]);
  check('"CN" change does not move an Operating Systems row', b.every(i => !i.movedTo && !i.mayHaveMoved), b.map(i => `${i.title}:${!!i.movedTo}:${!!i.mayHaveMoved}`).join(' | '));
  // "CN" cannot stand for "Operating Systems": nothing to check either.
  check('  and no check chip (no row it could mean)', b.every(i => !i.changeCheck));

  // CI case (tests/paste-circular.spec.ts): a CN journal and a DBMS extension in one paste.
  // "DBMS" cannot stand for "Computer Networks": the CN row stays as it is.
  const grp = P.scanChat([
    'SY AI&DS class group',
    'Please submit the Computer Networks lab journal by Monday, 14 December 2026 at 9:30 AM. Bring your signed practical sheets.',
    'DBMS assignment deadline extended from 15 December 2026 to Thursday, 17 December 2026 at 5:00 PM. Submit on the college portal.',
  ].join('\n'), new Date(2026, 11, 11, 10, 0)).items;
  P.resolveMoves(grp, () => 'General');
  check('DBMS extension leaves the CN journal alone', grp.every(i => !i.mayHaveMoved && !i.movedTo && !i.changeCheck), grp.map(i => `${i.title}:${!!i.mayHaveMoved}:${!!i.changeCheck}`).join(' | '));
  // "DBMS" can stand for "Database Management Systems".
  const dbm = run([at('9:00 am', 'Prof', 'Database Management Systems assignment due 20/12'), at('6:00 pm', 'Prof', 'DBMS assignment extended to 24/12')], () => 'General');
  check('"DBMS" may be "Database Management Systems"', dbm.some(i => i.mayHaveMoved) && dbm.some(i => i.changeCheck), dbm.map(i => `${i.title}:${!!i.mayHaveMoved}`).join(' | '));

  // No subject list (or it does not know the subject): never decide silently.
  const c = run([at('9:00 am', 'Prof', 'Computer Networks assignment due 20/12'), at('6:00 pm', 'Prof', 'CN assignment extended to 24/12')], () => 'General');
  const cOld = c.find(i => /due 20\/12/.test(i.text)), cNew = c.find(i => /extended/.test(i.text));
  check('unknown subjects: old row "may have moved", change row "check"', !!cOld && !!cOld.mayHaveMoved && !cOld.movedTo && !!cNew && cNew.changeCheck === true, `${cOld && cOld.mayHaveMoved} ${cNew && cNew.changeCheck}`);

  // Another teacher's row is never a candidate.
  const d = run([at('9:00 am', 'Prof. A', 'Computer Networks assignment due 20/12'), at('6:00 pm', 'Prof. B', 'CN assignment extended to 24/12')], () => 'General');
  check('another sender\'s row is not flagged', d.every(i => !i.mayHaveMoved && !i.movedTo), d.map(i => `${i.title}:${!!i.mayHaveMoved}`).join(' | '));

  // A link the parser made, between two known different subjects, is dropped.
  const e = run([at('9:00 am', 'Prof', 'DBMS lab file due 20/12'), at('6:00 pm', 'Prof', 'DBMS and CN lab file deadline extended to 24/12')], (t) => /\bCN\b/.test(t) ? 'Computer Networks' : /DBMS/.test(t) ? 'Database' : 'General');
  check('parser link between two different known subjects is dropped', e.every(i => !i.movedTo), e.map(i => `${i.title}:${!!i.movedTo}`).join(' | '));

  // Already-matched moves are left alone; nothing new reaches the task.
  const f = run([at('9:00 am', 'Prof', 'DBMS assignment 3 due 20/12'), at('6:00 pm', 'Prof', 'DBMS assignment 3 deadline extended to 24/12')], () => 'General');
  check('a clear DBMS move stays moved, no check chip', f.some(i => i.movedTo) && f.every(i => !i.changeCheck));
  const keys = Object.keys(P.candidateToTaskFields(aOld)).sort().join(',');
  check('task fields unchanged', keys === 'description,dueDate,source,taskType,title', keys);
}

console.log('\n18. Review fixes: chained extensions, "ke liye" (17 Dec 2026)');
{
  const DEC17 = new Date(2026, 11, 17, 10, 0);
  const at = (hm, msg) => `17/12/26, ${hm} - Prof: ${msg}`;
  const it = P.extractDeadlines([at('9:00 am', 'DBMS assignment due 20/12'), at('1:00 pm', 'DBMS assignment extended to 24/12'), at('6:00 pm', 'DBMS assignment extended again to 26/12')].join('\n'), DEC17);
  const d24 = it.find(i => /to 24\/12/.test(i.text)), d26 = it.find(i => /to 26\/12/.test(i.text));
  check('a second extension moves the first one too', !!d24 && !!d24.movedTo && fmtDay(d24.movedTo) === 'Sat 26 Dec', d24 && String(d24.movedTo));
  check('  the latest one is not moved', !!d26 && !d26.movedTo);
  const liye = P.extractDeadlines(at('9:00 am', 'Kal ke liye DBMS ppt banana hai'), DEC17);
  check('"kal ke liye … hai" is tomorrow, to check', liye.length === 1 && fmtDay(liye[0].date) === 'Fri 18 Dec' && liye[0].dayCheck === true, liye.map(describe).join(' | '));
}

console.log('\n19. Release review fixes: cancellations, same-day moves, numbered items, times, lists (17 Dec 2026)');
{
  const DEC17 = new Date(2026, 11, 17, 10, 0);
  const at = (hm, msg, who = 'Prof') => `17/12/26, ${hm} - ${who}: ${msg}`;
  const scan = (lines) => P.extractDeadlines(lines.join('\n'), DEC17);
  const find = (it, re) => it.find(i => re.test(i.text));

  let it = scan([at('9:00 am', 'DBMS quiz on 21/12'), at('1:00 pm', 'DBMS quiz on 21/12 cancelled')]);
  check('a cancellation calls off the earlier quiz too', it.length === 2 && it.every(i => i.cancelled), it.map(i => `${i.title}:${!!i.cancelled}`).join(' | '));
  it = scan([at('9:00 am', 'DBMS quiz on 21/12'), at('9:05 am', 'OS quiz on 21/12'), at('1:00 pm', 'DBMS quiz on 21/12 cancelled')]);
  check('  another subject\'s quiz that day stays on', !find(it, /^OS/).cancelled && find(it, /^DBMS quiz on 21\/12$/).cancelled);
  it = scan([at('9:00 am', 'DBMS quiz on 22/12'), at('1:00 pm', 'DBMS quiz on 21/12 cancelled')]);
  check('  the same subject on another day stays on', !find(it, /22\/12/).cancelled);
  it = scan([at('9:00 am', 'DBMS quiz 1 on 21/12'), at('9:05 am', 'DBMS quiz 2 on 21/12'), at('1:00 pm', 'DBMS quiz 2 on 21/12 cancelled')]);
  check('  a different number that day stays on', !find(it, /quiz 1/).cancelled);

  it = scan([at('9:00 am', 'DBMS assignment due 21/12 at 13:00'), at('1:00 pm', 'DBMS assignment moved to 21/12 at 15:00')]);
  const old = find(it, /13:00/), neu = find(it, /15:00/);
  check('a new time the same day moves the earlier row', !!old && !!old.movedTo && fmtT(old.movedTo) === '15:00' && !neu.movedTo, it.map(describe).join(' | '));
  it = scan([at('9:00 am', 'DBMS assignment due 21/12 at 13:00'), at('1:00 pm', 'DBMS assignment due 21/12 at 13:00')]);
  check('  a repeated reminder is still one row', it.length === 1 && !it[0].movedTo);
  it = scan([at('9:00 am', 'DBMS assignment due 21/12 at 13:00'), at('1:00 pm', 'OS assignment moved to 21/12 at 15:00')]);
  check('  another subject the same day is left alone', !find(it, /DBMS/).movedTo);
  it = scan([at('9:00 am', 'DBMS assignment due 21/12 at 13:00'), at('1:00 pm', 'Assignment moved to 21/12 at 15:00')]);
  check('  a change naming no subject does not move a same-day row', !find(it, /DBMS/).movedTo && !find(it, /DBMS/).mayHaveMoved);

  it = scan([at('9:00 am', 'DBMS assignment 1 due 20 December'), at('9:05 am', 'DBMS assignment 2 due 22 December'), at('1:00 pm', 'DBMS assignment deadline extended to 24 December')]);
  check('one subject, two numbered assignments: each only "may have moved"', it.filter(i => /assignment \d/.test(i.text)).every(i => i.mayHaveMoved && !i.movedTo), it.map(i => `${i.title}:${!!i.movedTo}/${!!i.mayHaveMoved}`).join(' | '));
  it = scan([at('9:00 am', 'DBMS assignment 1 due 20 December'), at('9:05 am', 'DBMS assignment 2 due 22 December'), at('1:00 pm', 'DBMS assignment 2 extended to 24 December')]);
  check('  a numbered change still moves only its own', !find(it, /assignment 1/).movedTo && !!find(it, /assignment 2 due/).movedTo);

  it = scan([at('1:00 pm', 'DBMS report extended from 20 Dec at 5 pm to 22 Dec at 8 pm')]);
  check('"from 20 Dec at 5 pm to 22 Dec at 8 pm" is 22 Dec, 8 pm', it.length === 1 && describe(it[0]) === 'sub, Tue 22 Dec, 20:00', it.map(describe).join(' | '));
  it = scan([at('1:00 pm', 'DBMS assignment due 21/12 05:30')]);
  check('"05:30" is 5:30 in the morning', it.length === 1 && describe(it[0]) === 'sub, Mon 21 Dec, 05:30', it.map(describe).join(' | '));
  it = scan([at('1:00 pm', 'DBMS assignment due 21/12 5:30')]);
  check('  a bare "5:30" is still read as college hours (17:30)', it.length === 1 && describe(it[0]) === 'sub, Mon 21 Dec, 17:30', it.map(describe).join(' | '));

  it = scan([at('1:00 pm', 'Submissions:\n1. DBMS - 21/12\n2. OS - 21/12')]);
  check('a listed pair on the same day is two rows', it.length === 2 && it.every(i => i.kind === 'sub'), it.map(i => i.title).join(' | '));
  it = scan([at('1:00 pm', 'DBMS assignment due 21/12\nlate submission after 21/12 gets half marks')]);
  check('  one deadline repeating its day in prose is one row', it.length === 1, it.map(i => i.title).join(' | '));

  it = scan([at('1:00 pm', 'DBMS assignment extended from Monday to Tuesday')]);
  check('"from Monday to Tuesday" is Tuesday', it.length === 1 && fmtDay(it[0].date) === 'Tue 22 Dec', it.map(describe).join(' | '));
  it = scan([at('1:00 pm', 'DBMS assignment extended from 20.12 to 22.12')]);
  check('"from 20.12 to 22.12" is 22 Dec', it.length === 1 && describe(it[0]) === 'sub, Tue 22 Dec, all day', it.map(describe).join(' | '));
  it = scan([at('1:00 pm', 'Lab practical shifted 10.30 to 12.30')]);
  check('  "10.30 to 12.30" is still a time', it.every(i => i.hasTime), it.map(describe).join(' | '));
  it = scan([at('9:00 am', 'Assignment due 22/12'), at('1:00 pm', 'Assignment preponed to 20/12')]);
  check('a preponed deadline with no subject moves the later row', !!find(it, /due 22/).movedTo && fmtDay(find(it, /due 22/).movedTo) === 'Sun 20 Dec');
  it = scan([at('9:00 am', 'Assignment due 22/12'), at('1:00 pm', 'Assignment extended to 20/12')]);
  check('  "extended" to an earlier day does not', !find(it, /due 22/).movedTo && !find(it, /due 22/).mayHaveMoved);
  it = P.extractDeadlines('DBMS assignment due 20/12\n(extended till 24/12)', DEC17);
  check('pasted "due 20/12" + "(extended till 24/12)" is one row on 24 Dec', it.length === 1 && fmtDay(it[0].date) === 'Thu 24 Dec' && !it[0].unsure, it.map(describe).join(' | '));
  // Spec review probes (PR #661): unrelated rows stay eligible.
  it = scan([at('9:00 am', 'DBMS quiz on 21/12'), at('9:05 am', 'DBMS lab exam on 21/12'), at('1:00 pm', 'DBMS quiz on 21/12 cancelled')]);
  check('  a lab exam the same day is not called off by a quiz cancellation', !find(it, /lab exam/).cancelled && find(it, /^DBMS quiz on 21\/12$/).cancelled);
  it = scan([at('9:00 am', 'DBMS quiz on 21/12'), at('1:00 pm', 'Is DBMS quiz on 21/12 cancelled?', 'Rahul')]);
  check('  a student asking if it is cancelled calls nothing off', !find(it, /^DBMS quiz on 21\/12$/).cancelled);
  it = scan([at('9:00 am', 'DBMS quiz on 21/12'), at('1:00 pm', 'DBMS quiz on 21/12 is not cancelled')]);
  check('  "not cancelled" does not call off the earlier row', !find(it, /^DBMS quiz on 21\/12$/).cancelled);
  for (const neg of ["hasn't been cancelled", 'isn’t cancelled', "won't be cancelled", 'has never been cancelled']) {
    it = scan([at('9:00 am', 'DBMS quiz on 21/12'), at('1:00 pm', `DBMS quiz on 21/12 ${neg}`)]);
    check(`  "${neg}" does not call off the earlier row`, !find(it, /^DBMS quiz on 21\/12$/).cancelled);
  }
  it = scan([at('9:00 am', 'DBMS quiz on 21/12'), at('1:00 pm', 'DBMS quiz on 21/12 cancelled', 'Rahul')]);
  check('  another sender cannot call off the teacher\'s quiz', !find(it, /^DBMS quiz on 21\/12$/).cancelled);
  it = scan([at('1:00 pm', 'DBMS assignment due 21/12\n- submit on moodle by 21/12\n- hard copy 21/12')]);
  check('  bullets under one deadline stay one row', it.length === 1, it.map(i => i.title).join(' | '));
  it = scan([at('1:00 pm', 'Reminder:\n- DBMS assignment due 21/12\n- Bring printout on 21/12')]);
  check('  a reminder list about one deadline stays one row', it.length === 1, it.map(i => i.title).join(' | '));
  it = scan([at('1:00 pm', 'Submissions:\n1. Computer Networks - 21/12\n2. Operating Systems - 21/12')]);
  check('  a "Submissions:" list of full names is two rows', it.length === 2 && it.every(i => i.kind === 'sub'), it.map(i => i.title).join(' | '));
  it = scan([at('1:00 pm', 'DBMS report extended from 5 pm on 20 Dec to 8 pm on 22 Dec')]);
  check('"from 5 pm on 20 Dec to 8 pm on 22 Dec" is 22 Dec, 8 pm', it.length === 1 && describe(it[0]) === 'sub, Tue 22 Dec, 20:00', it.map(describe).join(' | '));
  it = P.extractDeadlines('DBMS assignment due 20/12\nOS assignment extended to 24/12', DEC17);
  check('  a pasted change naming its own subject stays its own row', it.length === 2, it.map(describe).join(' | '));
}

console.log('\nTyped deadlines (welcome, Tasks and Today boxes)');
{
  const THU = new Date(2026, 11, 24, 18, 0); // Thursday 24 Dec 2026, 6 pm
  const W = 'DBMS worksheet';
  // [typed, date ('' = none, '?' = asks), time, title]
  const rows = [
    [`${W} due Monday 28 December 2026 at 5 PM`, '2026-12-28', '17:00', W],
    [`${W} Monday 28 December at 5:00 PM`, '2026-12-28', '17:00', W],
    [`${W} Monday 4 January at 5 PM`, '2027-01-04', '17:00', W],
    [`${W} Monday 11 January 2027`, '2027-01-11', '', W],
    [`${W} Mon, 4 Jan, 5 PM`, '2027-01-04', '17:00', W],
    [`${W} 28 December at 5 PM`, '2026-12-28', '17:00', W],
    [`${W} 15th March`, '2027-03-15', '', W],
    [`${W} 1 January at 9 AM`, '2027-01-01', '09:00', W],
    [`${W} Friday at 5 PM`, '2026-12-25', '17:00', W],
    [`${W} at 5 PM on Friday`, '2026-12-25', '17:00', W],
    [`${W} 5 PM Friday`, '2026-12-25', '17:00', W],
    [`${W} Friday, 5 PM`, '2026-12-25', '17:00', W],
    [`${W} tomorrow by 11:59 PM`, '2026-12-25', '23:59', W],
    [`${W} Friday 12 AM`, '2026-12-25', '00:00', W],
    [`${W} Friday 12 PM`, '2026-12-25', '12:00', W],
    [`${W} Friday 17:30`, '2026-12-25', '17:30', W],
    [`${W} Thursday`, '2026-12-31', '', W],
    [`${W} today`, '2026-12-24', '', W],
    [`${W} next week`, '2026-12-31', '', W],
    [`${W} 15th`, '2027-01-15', '', W],
    [`${W} on 15th at 5 PM`, '2027-01-15', '17:00', W],
    [`${W} 15th at 5 PM`, '2027-01-15', '17:00', W],
    [`${W} 15th by 5 PM`, '2027-01-15', '17:00', W],
    [`${W} 15th @ 5pm`, '2027-01-15', '17:00', W],
    [`${W} 28 November`, '2026-11-28', '', W], // passed: the boxes decide what to do
    // Left for the student: ranges, a time that is not beside the day, numbers that are not dates.
    ['Lab Friday 2 PM to 5 PM', '2026-12-25', '', 'Lab 2 PM to 5 PM'],
    ['Meet at 5 PM about the Friday quiz', '2026-12-25', '', 'Meet at 5 PM about the quiz'],
    ['Monday lecture notes due 30 December', '2026-12-30', '', 'Monday lecture notes'],
    ['2nd assignment', '', '', '2nd assignment'],
    ['2nd assignment at 5 PM', '', '', '2nd assignment at 5 PM'],
    ['Essay 2nd at lab 5 PM', '', '', 'Essay 2nd at lab 5 PM'],
    ['Math assignment', '', '', 'Math assignment'],
    ['31st', '2026-12-31', '', '31st'],
    // Two possible days: ask, never guess.
    ['Essay 04/05/2030 at 5 PM', '?', '17:00', 'Essay'],
    [`${W} next Monday`, '?', '', W],
    [`${W} next week Friday`, '?', '', null],
    [`${W} Tuesday 28 December`, '?', '', null],
  ];
  for (const [text, date, time, title] of rows) {
    const r = P.readTypedDeadline(text, THU);
    const got = r.question ? '?' : r.date ? P.ymd(r.date) : '';
    check(`"${text}"`, got === date && r.time === time && (title === null || r.title === title), JSON.stringify({ got, ...r }));
  }
  check('a weekday that is not that date says so', /28 Dec.*not a Tuesday/.test(P.readTypedDeadline('Lab Tuesday 28 December', THU).question));
  check('both readings of 04/05 are named', P.readTypedDeadline('Essay 04/05/2030', THU).question === '4 May or 5 Apr 2030?');
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
