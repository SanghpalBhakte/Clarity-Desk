// The smaller copies of app.js and style.css that jsDelivr makes: a ship stops when one is
// missing, cut short, or made from another commit, so phones never get a broken app.
import { MIN_FILES, minName, fullName, badMinCopy } from '../scripts/ship-min.mjs';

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

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('All smaller-copy checks passed.');
