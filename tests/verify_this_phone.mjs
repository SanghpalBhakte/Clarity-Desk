// "this phone" on phones, "this computer" with a mouse or trackpad (GLOSSARY → This phone, #476),
// and the laptop sidebar opens Daily Briefing. Source checks only: nothing here runs the app.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fails = 0;
const check = (name, ok, msg = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${msg}`}`); if (!ok) fails++; };

const app = read('app.js');
const defs = app.match(/^const ON_COMPUTER = .*\n^const THIS_PHONE = .*\n^const THIS_PHONE_CAP = .*$/m);
check('ON_COMPUTER, THIS_PHONE and THIS_PHONE_CAP are defined together', !!defs);
if (defs) {
  const run = (matches) => new Function('window', `${defs[0]}; return [THIS_PHONE, THIS_PHONE_CAP];`)(
    matches === null ? {} : { matchMedia: (q) => ({ matches: matches && q === '(hover: hover) and (pointer: fine)' }) });
  check('mouse or trackpad -> this computer', JSON.stringify(run(true)) === '["this computer","This computer"]', JSON.stringify(run(true)));
  check('touch -> this phone', JSON.stringify(run(false)) === '["this phone","This phone"]', JSON.stringify(run(false)));
  check('no matchMedia (old browser, tests) -> this phone', JSON.stringify(run(null)) === '["this phone","This phone"]');
}

// Every line students can read uses THIS_PHONE: "this phone" may only appear in comments.
for (const f of ['app.js', 'vault-ui.js', 'whatsapp-import.js', 'desk-assistant.js']) {
  const left = read(f).split('\n')
    .map((line, i) => ({ line, n: i + 1 }))
    .filter(({ line }) => {
      const at = line.search(/this phone|This phone/);
      if (at < 0) return false;
      const code = line.trimStart();
      if (code.startsWith('//') || code.startsWith('*') || code.startsWith('const THIS_PHONE')) return false;
      if (line.includes("=== 'On this phone only'")) return false;   // init(): spots index.html's starting badge text
      const comment = line.indexOf('//');
      return comment < 0 || comment > at;
    });
  check(`${f}: no hard-coded "this phone" in student text`, !left.length, left.map((l) => `${l.n}: ${l.line.trim().slice(0, 80)}`).join(' | '));
}
for (const f of ['whatsapp-import.js', 'vault-ui.js', 'desk-assistant.js']) {
  check(`${f} gets THIS_PHONE from its deps`, /const \{[^}]*\bTHIS_PHONE\b[^}]*\} = deps;/.test(read(f)));
}

const html = read('index.html');
const row = html.match(/<div class="nav-item[^"]*" data-nav="summary" onclick="navigateTo\('summary'\)" id="sidebar-summary"[^>]*>[\s\S]*?<\/div>/);
check('laptop sidebar has a Daily Briefing row', !!row && /Daily Briefing/.test(row[0]));
check('Daily Briefing sits between Vault and College portal',
  html.indexOf('id="sidebar-links"') < html.indexOf('id="sidebar-summary"') && html.indexOf('id="sidebar-summary"') < html.indexOf('id="sidebar-portal"'));

if (fails) { console.error(`\n${fails} this-phone check(s) failed.`); process.exit(1); }
console.log('\nthis-phone checks passed.');
