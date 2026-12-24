// Size guard: app.js and style.css may not quietly grow. Each has a line ceiling in
// tests/size-ceiling.json. Over it fails; so does more than 150 lines under, so room
// gained is not spent again. New features go in their own lazy file.
// To change a ceiling, up or down, add to its "raised" list: { "date", "from", "to", "why" }.
// Lowering is written down too, so the room cannot be taken back without a new reason.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SLACK = 150;
// The ceilings the guard started with (2026-12-22). Any other ceiling needs a written entry.
const START = { 'app.js': 26222, 'style.css': 9872 };

function problems(file, count, { lines, raised = [] }, start) {
  const out = [];
  const last = raised[raised.length - 1];
  if (raised.some((r) => !r.date || !Number.isInteger(r.from) || !Number.isInteger(r.to) || String(r.why || '').trim().length < 20)) {
    out.push(`${file}: every "raised" entry needs date, from, to and a why of at least 20 characters.`);
  }
  if (lines !== (last ? last.to : start)) {
    out.push(`${file}: the ceiling is ${lines} but ${last ? `the latest "raised" entry ends at ${last.to}` : `it started at ${start}`}. Add a "raised" entry with "to": ${lines} and why.`);
  }
  if (count > lines) {
    out.push(`${file} is ${count - lines} lines over its ceiling. Move something out (pattern: \`createVaultUi(deps)\` in vault-ui.js), or raise the ceiling with a reason.`);
  }
  if (lines - count > SLACK) {
    out.push(`${file} is ${lines - count} lines under its ceiling. Lower "lines" to ${count} and add a "raised" entry that ends there.`);
  }
  return out;
}

let fails = 0;
const check = (name, ok, msg = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${msg}`}`); if (!ok) fails++; };

// The rules themselves, with made-up counts.
const run = (count, entry) => problems('x.js', count, entry, 1000).join(' | ');
const plain = { lines: 1000, raised: [] };
const entry = (to, why = 'A new screen could not be split out yet') => ({ date: '2027-01-01', from: 1000, to, why });
check('over the ceiling fails and says by how much', run(1040, plain).includes('x.js is 40 lines over its ceiling'));
check('exactly at the ceiling passes', run(1000, plain) === '');
check('150 under passes', run(850, plain) === '');
check('151 under fails', run(849, plain).includes('151 lines under'));
check('a ceiling raised with no entry fails', run(1100, { lines: 1100, raised: [] }).includes('Add a "raised" entry'));
check('a raise with a reason passes', run(1100, { lines: 1100, raised: [entry(1100)] }) === '');
check('a raise without a reason fails', run(1100, { lines: 1100, raised: [entry(1100, 'more room')] }).includes('at least 20 characters'));
check('the latest entry must match the ceiling', run(1200, { lines: 1200, raised: [entry(1100)] }).includes('ends at 1100'));
check('a ceiling lowered with no entry fails', run(900, { lines: 900, raised: [] }).includes('Add a "raised" entry'));

const ceilings = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'size-ceiling.json'), 'utf8'));
for (const file of Object.keys(START)) {
  const count = fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n').length - 1;
  const found = ceilings[file] ? problems(file, count, ceilings[file], START[file]) : [`${file} has no entry in tests/size-ceiling.json.`];
  check(`${file} fits its ceiling (${count} of ${ceilings[file]?.lines})`, !found.length, found.join(' | '));
}
if (fails) process.exit(1);
console.log('Size ceiling checks passed.');
