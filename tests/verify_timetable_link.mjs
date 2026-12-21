// Timetable link (docs/superpowers/specs/2026-12-10-timetable-link.md):
// encode -> decode keeps the classes, leaves out ids, marks and names, and
// everything read from a link is checked and capped before the review.
import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const appSrc = fs.readFileSync(`${ROOT}/app.js`, 'utf8');

const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
  clear: () => { for (const k of Object.keys(store)) delete store[k]; }
};
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
globalThis.window = globalThis;
const replaced = [];
globalThis.location = { origin: 'https://claritydesk.web.app', pathname: '/', search: '', hash: '' };
globalThis.history = { replaceState: (_s, _t, url) => { replaced.push(url); globalThis.location.hash = ''; } };
const el = () => ({
  style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  appendChild() {}, remove() {}, focus() {}, addEventListener() {}, removeEventListener() {},
  setAttribute() {}, querySelector: () => null, querySelectorAll: () => [], value: '', textContent: ''
});
globalThis.document = {
  readyState: 'loading', getElementById: el, querySelector: () => null, querySelectorAll: () => [],
  addEventListener() {}, removeEventListener() {}, createElement: el,
  body: el(), documentElement: el()
};

const code = appSrc.replace(/import\s+\{[^}]*\}\s+from\s+['"][^'"]*['"];?/g, `
  const STUDENT = { name: 'T', batch: 'A1', roll: '1' };
  const TIMETABLE = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  const EMPTY_TIMETABLE = TIMETABLE;
  const ASSIGNMENTS = []; const NOTICES = []; const QUICK_LINKS = []; const DEV_UPDATES = [];
`);
const app = new Function(`${code}\n return { buildTimetableLink, decodeTimetableLink, encodeTimetableLinkPayload,
  timetableLinkRowsFromSaved, timetableLinkGroups, timetableLinkPayload, findTimetableLinkCode,
  timetableLinkMissesGroup, takeTimetableLinkFromAddress, USAGE_EVENTS };`)();

let passed = 0, failed = 0;
async function check(name, fn) {
  try {
    const problem = await fn();
    if (problem) { failed++; console.error(`FAIL ${name}: ${problem}`); }
    else { passed++; console.log(`ok   ${name}`); }
  } catch (err) { failed++; console.error(`FAIL ${name}: threw ${err && err.stack || err}`); }
}
const codeOf = (url) => url.split('#tt=')[1];
async function rawJson(c) {
  const bin = Buffer.from(c.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  const s = new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return await new Response(s).text();
}

const SAVED = {
  1: [
    { subject: 'Data Structures', code: 'CS301', time: '10:00', end: '11:00', type: 'lecture', batches: [], room: 'B-204', teacher: 'Prof. Rao', cid: 'k3f9a2' },
    { subject: 'DS Lab', code: 'CSL301', time: '13:30', end: '15:30', type: 'lab', batches: ['B1'], room: 'Lab 2', teacher: 'Prof. Lab', cid: 'x1' },
    { subject: 'DS Lab', code: 'CSL301', time: '13:30', end: '15:30', type: 'lab', batches: ['B2'], room: 'Lab 3', teacher: 'Prof. Lab', cid: 'x2' }
  ],
  2: [{ subject: 'Recess', code: '', time: '12:00', end: '12:30', type: 'recess', batches: [] }],
  3: [], 4: [], 5: [], 6: [],
  0: [{ subject: 'Sunday thing', code: 'S', time: '10:00', end: '11:00', type: 'lecture', batches: [] }]
};

await check('round trip keeps every Mon-Sat class and its fields', async () => {
  const url = await app.buildTimetableLink(app.timetableLinkRowsFromSaved(SAVED), '2026-12-03');
  if (!url.startsWith('https://claritydesk.web.app/class.html#tt=')) return `bad url ${url.slice(0, 40)}`;
  const link = await app.decodeTimetableLink(codeOf(url));
  if (!link) return 'decoded to null';
  if (link.date !== '2026-12-03') return `date ${link.date}`;
  if (link.groups.join() !== 'B1,B2') return `groups ${link.groups}`;
  if (link.rows.length !== 4) return `expected 4 rows (Sunday left out), got ${link.rows.length}`;
  const lab2 = link.rows.find(r => r.batches.join() === 'B2');
  if (!lab2 || lab2.day !== 'Mon' || lab2.room !== 'Lab 3' || lab2.time !== '13:30' || lab2.end !== '15:30' || lab2.type !== 'lab') return `lab row ${JSON.stringify(lab2)}`;
  const recess = link.rows.find(r => r.day === 'Tue');
  if (!recess || recess.type !== 'off') return `recess should become off: ${JSON.stringify(recess)}`;
  return '';
});

await check('the link carries no class ids, marks or name', async () => {
  store.cos_profile = JSON.stringify({ name: 'Riya Secret' });
  const url = await app.buildTimetableLink(app.timetableLinkRowsFromSaved(SAVED), '2026-12-03');
  const json = await rawJson(codeOf(url));
  if (/k3f9a2|"cid"|Riya|attend/i.test(json)) return `leaked: ${json.slice(0, 200)}`;
  const link = await app.decodeTimetableLink(codeOf(url));
  if (link.rows.some(r => 'cid' in r)) return 'a decoded row has a cid';
  return '';
});

await check('a full week stays short enough for a chat link', async () => {
  const subs = ['Data Structures', 'Operating Systems', 'Computer Networks', 'Database Management Systems', 'Theory of Computation', 'Software Engineering'];
  const tt = { 0: [] };
  for (let d = 1; d <= 6; d++) {
    tt[d] = subs.map((s, i) => ({ subject: s, code: `CS30${i}`, time: `${String(9 + i).padStart(2, '0')}:00`, end: `${String(10 + i).padStart(2, '0')}:00`, type: 'lecture', batches: [], room: `B-20${i}`, teacher: `Prof. T${i}` }));
    for (const b of ['B1', 'B2', 'B3']) tt[d].push({ subject: 'Lab', code: 'CSL', time: '16:00', end: '18:00', type: 'lab', batches: [b], room: `Lab ${b}`, teacher: 'Prof. L' });
  }
  const url = await app.buildTimetableLink(app.timetableLinkRowsFromSaved(tt));
  return url.length > 3000 ? `link is ${url.length} chars` : '';
});

const enc = (payload) => app.encodeTimetableLinkPayload(payload);
const row = (over = []) => Object.assign(['10:00', '11:00', 'Maths', 'M1', 'lecture', 'R1', 'Prof', []], over);

await check('a newer format (v: 2) is refused', async () =>
  (await app.decodeTimetableLink(await enc({ v: 2, d: '2026-12-03', g: [], t: { Mon: [row()] } }))) ? 'accepted v2' : '');

await check('more than 200 classes is refused', async () => {
  const many = Array.from({ length: 201 }, () => row());
  return (await app.decodeTimetableLink(await enc({ v: 1, d: '2026-12-03', g: [], t: { Mon: many } }))) ? 'accepted 201 rows' : '';
});

await check('junk, empty and oversized codes are refused', async () => {
  for (const bad of ['', 'not base64 !!', 'AAAAAAAAAAAA', 'A'.repeat(12001), null]) {
    if (await app.decodeTimetableLink(bad)) return `accepted ${String(bad).slice(0, 20)}`;
  }
  return '';
});

await check('a link with no usable class is refused', async () =>
  (await app.decodeTimetableLink(await enc({ v: 1, d: '2026-12-03', g: [], t: { Mon: [row({ 0: 'soon', 1: 'later' })] } }))) ? 'accepted' : '');

await check('bad rows are dropped and text is cleaned and cut', async () => {
  const link = await app.decodeTimetableLink(await enc({ v: 1, d: 'yesterday', t: {
    Mon: [row({ 0: 'xx' }), row({ 2: 'A'.repeat(300), 4: 'weird', 7: ['b1', '<img>', 'TOOLONG', 'B1'] }), 'not a row'],
    Sun: [row()], Tue: 'nope'
  } }));
  if (!link) return 'decoded to null';
  if (link.rows.length !== 1) return `expected 1 row, got ${link.rows.length}`;
  const r = link.rows[0];
  if (r.subject.length !== 80) return `subject not cut: ${r.subject.length}`;
  if (r.type !== 'lecture') return `type ${r.type}`;
  if (r.batches.join() !== 'B1') return `batches ${r.batches}`;
  if (link.date !== '') return `date ${link.date}`;
  if (link.groups.join() !== 'B1') return `groups worked out from rows: ${link.groups}`;
  return '';
});

await check('the link is found inside a pasted WhatsApp message', async () => {
  const msg = '[03/12/26, 9:14 PM] Riya: Our class timetable for Clarity Desk. Open this to add it without scanning: https://claritydesk.web.app/#tt=abcDEF123_-xyz thanks';
  const found = app.findTimetableLinkCode(msg);
  if (found !== 'abcDEF123_-xyz') return `found ${found}`;
  return app.findTimetableLinkCode('DBMS assignment by Dec 15. https://claritydesk.web.app/#dashboard') ? 'false positive' : '';
});

await check('the new class.html address is found in a pasted message too', async () =>
  app.findTimetableLinkCode('Open this: https://claritydesk.web.app/class.html#tt=abcDEF123_-xyz') === 'abcDEF123_-xyz' ? '' : 'not found');

await check('a whole chat export that contains a link is left to the deadline finder', async () => {
  const line = '[04/12/26, 10:02 AM] Sam: DBMS assignment due Monday, submit on the portal\n';
  const chat = line.repeat(40) + 'https://claritydesk.web.app/#tt=abcDEF123_-xyz\n' + line.repeat(40);
  return app.findTimetableLinkCode(chat) ? 'took the chat as a timetable link' : '';
});

await check('missing-group warning only when the chosen group has no labs in the link', async () => {
  const cases = [
    [['B1'], 'B2', true], [['B1'], 'B1', false], [['B1'], 'b1', false], [['B'], 'B2', false],
    [['B1'], 'all', false], [[], 'B2', false], [['B1', 'B2'], '', false]
  ];
  for (const [g, chosen, want] of cases) {
    if (app.timetableLinkMissesGroup(g, chosen) !== want) return `${g} / ${chosen} should be ${want}`;
  }
  return '';
});

await check('the address loses #tt= after it is read, and other pages are left alone', async () => {
  location.hash = '#tt=abc123XYZ';
  const got = app.takeTimetableLinkFromAddress();
  if (got !== 'abc123XYZ') return `got ${got}`;
  if (replaced.at(-1) !== '/') return `address set to ${replaced.at(-1)}`;
  location.hash = '#timetable';
  return app.takeTimetableLinkFromAddress() !== null ? 'took a normal page hash' : '';
});

await check('both usage events are allow-listed', async () =>
  ['timetable_link_sent', 'timetable_link_opened'].every(e => app.USAGE_EVENTS.includes(e)) ? '' : 'missing');

console.log(`\n${passed}/${passed + failed} passed`);
if (failed) process.exit(1);
