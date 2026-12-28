// ==================================================================
// Clarity Desk: STUDENT TEXT IS SHOWN AS TEXT (AUDIT #5)
// ==================================================================
// Task titles, subjects, rooms and notes come from typing, WhatsApp
// imports, photo scans, backups and other devices. Pages are built from
// HTML strings, so each of those values must go through escHtml_cd /
// escAttr_cd, or jsArg_cd inside an inline onclick. Locked down here:
//  - jsArg_cd survives apostrophes, quotes and markup (decoded the way a
//    browser decodes an attribute, it is one JS string with the same text);
//  - the raw forms that used to be in the templates do not come back.
// ==================================================================
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { decodeAttr } from './handler-calls.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const scanners = fs.readFileSync(path.join(ROOT, 'scanners.js'), 'utf8');
// Every top-level script: app.js plus the files split out of it (vault-ui.js,
// desk-assistant.js, ...) and any added later.
const SCRIPTS = fs.readdirSync(ROOT).filter((f) => f.endsWith('.js')).sort()
  .map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
let total = 0, passed = 0;
function check(name, ok) {
  total++;
  if (ok === true) { passed++; console.log(`✓ [PASS] ${name}`); }
  else console.error(`✗ [FAIL] ${name}${ok ? ': ' + ok : ''}`);
}
const fnSrc = (name) => {
  const i = app.indexOf(`function ${name}(`);
  return i < 0 ? '' : app.slice(i, app.indexOf('\n}\n', i) + 2);
};

console.log('🛡  STUDENT TEXT IS SHOWN AS TEXT');
const { escHtml_cd, escAttr_cd, jsArg_cd } = new Function(`${fnSrc('escHtml_cd')}${fnSrc('escAttr_cd')}${fnSrc('jsArg_cd')} return { escHtml_cd, escAttr_cd, jsArg_cd };`)();

for (const v of ["Women's Studies", 'Say "hi"', '<img src=x onerror=alert(1)>', "'); alert(1); ('", 'a\\b', 'R&D', '', null]) {
  const out = jsArg_cd(v);
  let got;
  try { got = new Function('f', `return f(${decodeAttr(out)});`)((x) => x); } catch (e) { got = `threw ${e.message}`; }
  check(`jsArg_cd keeps ${JSON.stringify(v)} as one string`, got === String(v ?? '') || `got ${JSON.stringify(got)}`);
  check(`jsArg_cd ${JSON.stringify(v)} cannot end the attribute`, !/["<>]/.test(out) || out);
}
check('escAttr_cd escapes quotes and markup', escAttr_cd(`<a href="x">'`) === '&lt;a href=&quot;x&quot;&gt;&#39;');

// Raw forms that used to put student text straight into the page.
const RAW = [
  [/>\$\{a\.title\}</, 'task title as raw HTML'],
  [/"assignment-desc">\$\{a\.description\}/, 'task description as raw HTML'],
  [/openSubjectHub\('\$\{/, "openSubjectHub('${…}') (breaks on an apostrophe)"],
  [/AttendanceAction\('\$\{subj\./, "logSubjectAttendanceAction('${subj…}')"],
  [/showBaselineModal\('\$\{subj\./, "showBaselineModal('${subj…}')"],
  [/showAssignmentModal\(null, '\$\{subj\./, "showAssignmentModal(null, '${subj.name}')"],
  [/"tt-note">\$\{c\.notes\}/, 'timetable note as raw HTML'],
  [/<strong>\$\{c\.room\}<\/strong>/, 'room as raw HTML'],
  [/aria-label="Mark \$\{c\.subject\}/, 'subject raw in an aria-label'],
  [/>\$\{n\.title\}</, 'notice title as raw HTML'],
  [/>\$\{s\.name\}</, 'subject name as raw HTML'],
  // A helper inside quotes in an inline handler: use fn(${jsArg_cd(x)}), no quotes.
  [/\bon[a-z]+="[^"]*'\$\{(vaultEsc|jsArg)\(/, "inline handler with '${vaultEsc(…)}' or '${jsArg(…)}' (use jsArg_cd)"],
];
for (const [re, what] of RAW) {
  const hits = SCRIPTS.flatMap(([f, src]) => src.split('\n').map((l, i) => re.test(l) ? `${f}:${i + 1}` : '').filter(Boolean));
  check(`no ${what}`, hits.length === 0 || hits.join(', '));
}
check('scanners.js: subject options are escaped', !/<option value="\$\{(s\.name|r\.subject)\}/.test(scanners) || 'raw option value');
// formatDisplayTime returns text it cannot read as a time unchanged, and a restored
// backup's class time is not checked, so Today's HTML escapes it.
for (const fn of ['c2RowHTML', 'c2WayBackSheetHTML']) {
  check(`${fn}: class time is escaped`, (fnSrc(fn) && !/\$\{formatDisplayTime\(/.test(fnSrc(fn))) || 'bare ${formatDisplayTime(…)}');
}

console.log(`\nESCAPING: ${passed}/${total} passed`);
if (passed !== total) process.exit(1);
