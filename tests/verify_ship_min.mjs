// The smaller copies of app.js and style.css that jsDelivr makes: a ship stops when one is
// missing, cut short, or made from another commit, so phones never get a broken app.
// Also the jsDelivr check itself, with a fake network: a saved 404 is purged, wrong content never is.
import { MIN_FILES, minName, fullName, badMinCopy, cdnProblem } from '../scripts/ship-min.mjs';

let failed = 0;
const check = (name, ok, got) => { if (ok) console.log(`✓ ${name}`); else { failed++; console.log(`✗ [FAIL] ${name}${got === undefined ? '' : `: ${got}`}`); } };

const SHA = 'a'.repeat(40), OTHER = 'b'.repeat(40);
const banner = (f, sha = SHA) => `/**\n * Minified by jsDelivr using Terser v5.51.2.\n * Original file: /gh/SanghpalBhakte/Clarity-Desk@${sha}/${f}\n */\n`;
const js = `// A long comment that the smaller copy drops.\nimport { A } from './data.js';\nwindow.navigate = function navigate(page) { return page + A; };\nwindow.showToast = () => 1;\nimport('./vault-ui.js');\n`;
const jsMin = `import{A}from"./data.js";window.navigate=function(a){return a+A},window.showToast=()=>1,import("./vault-ui.js");`;
const css = `/* a comment */\n:root { --ink: #111; }\n.card { color: var(--ink); }\n@media (max-width: 540px) { .c2-now { color: red; } }\n`;
const cssMin = `:root{--ink:#111}.card{color:var(--ink)}@media (max-width:540px){.c2-now{color:red}}`;
const okJs = badMinCopy('app.js', SHA, js, banner('app.js') + jsMin);
const okCss = badMinCopy('style.css', SHA, css, banner('style.css') + cssMin);

check('app.js and style.css use smaller copies', JSON.stringify(MIN_FILES) === '["app.js","style.css"]', JSON.stringify(MIN_FILES));
check('names go both ways', minName('app.js') === 'app.min.js' && fullName('style.min.css') === 'style.css' && fullName('data.js') === 'data.js');
check('a third-party .min.js keeps its name', fullName('vendor/jszip.min.js') === 'vendor/jszip.min.js', fullName('vendor/jszip.min.js'));
check('a good app.js copy passes', okJs === '', okJs);
check('a good style.css copy passes', okCss === '', okCss);
check('made from another commit', /commit/.test(badMinCopy('app.js', SHA, js, banner('app.js', OTHER) + jsMin)));
check('an error page instead of the file', badMinCopy('app.js', SHA, js, 'Failed to minify the file.') !== '');
check('cut short: does not parse', /parse/.test(badMinCopy('app.js', SHA, js, banner('app.js') + jsMin.slice(0, 60))));
check('app.js without one of its window functions', /showToast/.test(badMinCopy('app.js', SHA, js, banner('app.js') + jsMin.replace('window.showToast=()=>1,', ''))));
check('app.js without one of its later files', /vault-ui/.test(badMinCopy('app.js', SHA, js, banner('app.js') + jsMin.replace(',import("./vault-ui.js")', ''))));
check('style.css without one of its classes', /c2-now/.test(badMinCopy('style.css', SHA, css, banner('style.css') + cssMin.replace('.c2-now', '.x'))));
check('style.css without one of its variables', /--ink/.test(badMinCopy('style.css', SHA, css, banner('style.css') + cssMin.replace('--ink:#111', ''))));
check('style.css cut short: brackets left open', /cut short/.test(badMinCopy('style.css', SHA, css, banner('style.css') + cssMin.slice(0, -1))));

// ── Asking jsDelivr, with a fake network and a fake clock ──
const CDN = 'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@';
const PURGE = `https://purge.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@${SHA}/`;
const good = { 'app.js': js, 'app.min.js': banner('app.js') + jsMin, 'data.js': 'export const A = 1;\n' };
// answer(name, purgesSoFar) gives [status, text], or throws. Each request takes `slow` ms of the fake clock.
async function ask(files, answer, { slow = 0, purgeStatus = 200 } = {}) {
  let clock = 0;
  const gets = [], purges = [];
  const net = {
    now: () => clock,
    wait: async (ms) => { clock += ms; },
    fetch: async (url, timeout) => {
      clock += Math.min(slow, timeout);
      if (slow > timeout) throw new Error('timed out');
      if (url.startsWith(PURGE)) { purges.push(url.slice(PURGE.length)); return new Response('{}', { status: purgeStatus }); }
      if (!url.startsWith(CDN + SHA + '/')) throw new Error(`unexpected address ${url}`);
      const name = url.slice((CDN + SHA + '/').length);
      gets.push(name);
      const [status, text] = answer(name, purges.filter((p) => p === name).length);
      return new Response(text, { status });
    },
  };
  const problem = await cdnProblem(CDN, SHA, files, (f) => good[f], net);
  return { problem, gets, purges, clock };
}
const ok = (name) => [200, good[name]];
const see = (r) => JSON.stringify(r);

let r = await ask(['app.js', 'data.js'], ok);
check('200 at once: passes, one request a file, never purges', r.problem === '' && r.gets.length === 3 && !r.purges.length, see(r));

r = await ask(['app.js', 'data.js'], (n, purged) => (n === 'app.min.js' && !purged ? [404, ''] : ok(n)));
check('404, then purge, then 200: passes, and only that file is purged', r.problem === '' && r.purges.join() === 'app.min.js', see(r));

let seen = 0;
r = await ask(['data.js'], (n) => (++seen < 3 ? [404, ''] : ok(n)));
check('404 that clears in the normal tries: never purges', r.problem === '' && !r.purges.length, see(r));

r = await ask(['app.js', 'data.js'], (n) => (n === 'app.min.js' ? [404, ''] : ok(n)));
check('404 every time: fails and names the exact purge address', r.problem.includes('app.min.js (HTTP 404') && r.problem.includes(`${PURGE}app.min.js`) && !r.problem.includes(`${PURGE}data.js`) && r.problem.includes('NOT deployed'), see(r));
check('404 every time: a few purges, about 2 minutes at most', r.purges.length === 3 && r.clock <= 120000, see(r));

r = await ask(['data.js'], () => [404, ''], { slow: 25000 });
check('404 every time on a slow network: still stops at about 2 minutes', r.problem.includes(`${PURGE}data.js`) && r.clock <= 120000, see(r));

r = await ask(['data.js'], () => [404, ''], { purgeStatus: 429 });
check('a refused purge is named and still fails', /purge: HTTP 429/.test(r.problem), see(r));

r = await ask(['data.js'], () => [200, 'something else']);
check('wrong content: fails and never purges', r.problem.includes('data.js (content differs)') && !r.purges.length && !r.problem.includes('purge.jsdelivr'), see(r));

r = await ask(['app.js'], (n) => (n === 'app.min.js' ? [200, good[n].slice(0, -30)] : ok(n)));
check('a bad smaller copy: fails and never purges', r.problem.includes('app.min.js (') && !r.purges.length, see(r));

r = await ask(['data.js'], (n, purged) => (purged ? [200, 'something else'] : [404, '']));
check('wrong content after a purge: fails, no second purge', r.problem.includes('content differs') && r.purges.length === 1, see(r));

r = await ask(['data.js'], () => [503, '']);
check('another error: fails and never purges', r.problem.includes('HTTP 503') && !r.purges.length, see(r));

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('All smaller-copy checks passed.');
