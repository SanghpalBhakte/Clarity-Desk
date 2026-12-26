// Clarity Desk: Auto dark mode + palette names (Today C2, Task 2). Pure-function checks.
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
globalThis.setTimeout = () => 0;
globalThis.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = () => {};
globalThis.window = globalThis;
const stub = () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, remove() {}, focus() {}, value: '', textContent: '', innerHTML: '', querySelector: () => null, querySelectorAll: () => [], setAttribute() {}, getAttribute: () => null, addEventListener() {} });
globalThis.document = {
  getElementById: () => stub(), querySelector: () => null, querySelectorAll: () => [],
  activeElement: null, hidden: false, addEventListener() {}, removeEventListener() {},
  createElement: () => stub(), body: { appendChild() {} }, documentElement: { setAttribute() {}, getAttribute: () => null, style: {} }
};

const code = appSrc.replace(/import\s+\{[^}]*\}\s+from\s+['"][^'"]*['"];?/g, `
  const STUDENT = { name: '', batch: '', roll: '' };
  const TIMETABLE = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  const EMPTY_TIMETABLE = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  const ASSIGNMENTS = []; const QUICK_LINKS = []; const DEV_UPDATES = [];
  const NOTICES = [];
`);
const app = new Function(`${code}\n return { resolveThemeMode, normalizeThemeSetting, nextThemeSetting, ACCENT_LABELS, PALETTE_SWATCHES, THEME_LABELS, ALL_ACCENTS, LEGACY_ACCENT_THEME_MAP };`)();
let fails = 0;
const check = (name, ok) => { if (!ok) { fails++; console.error('FAIL', name); } else console.log('ok  ', name); };

check('no saved value is auto', app.normalizeThemeSetting(null) === 'auto');
check('midnight-ink stays', app.normalizeThemeSetting('midnight-ink') === 'midnight-ink');
check('paper-slate stays', app.normalizeThemeSetting('paper-slate') === 'paper-slate');
check('auto stays', app.normalizeThemeSetting('auto') === 'auto');
check('legacy quiet-dark maps to midnight-ink', app.normalizeThemeSetting('quiet-dark') === 'midnight-ink');
check('legacy light maps to paper-slate', app.normalizeThemeSetting('light') === 'paper-slate');
check('legacy flat palette theme maps to paper-slate', app.normalizeThemeSetting('dusty-rose') === 'paper-slate');
check('garbage becomes auto', app.normalizeThemeSetting('banana') === 'auto');
check('empty string becomes auto', app.normalizeThemeSetting('') === 'auto');
check('prototype keys do not leak', app.normalizeThemeSetting('constructor') === 'auto' && app.normalizeThemeSetting('__proto__') === 'auto');
check('auto + phone dark = midnight-ink', app.resolveThemeMode('auto', true) === 'midnight-ink');
check('auto + phone light = paper-slate', app.resolveThemeMode('auto', false) === 'paper-slate');
check('saved light wins over a dark phone', app.resolveThemeMode('paper-slate', true) === 'paper-slate');
check('saved dark wins over a light phone', app.resolveThemeMode('midnight-ink', false) === 'midnight-ink');
check('garbage follows the phone', app.resolveThemeMode('banana', true) === 'midnight-ink' && app.resolveThemeMode(null, false) === 'paper-slate');
check('tap cycle, light phone: auto -> dark -> light -> auto', app.nextThemeSetting('auto', false) === 'midnight-ink' && app.nextThemeSetting('midnight-ink', false) === 'paper-slate' && app.nextThemeSetting('paper-slate', false) === 'auto');
check('tap cycle, dark phone: auto -> light -> dark -> auto', app.nextThemeSetting('auto', true) === 'paper-slate' && app.nextThemeSetting('paper-slate', true) === 'midnight-ink' && app.nextThemeSetting('midnight-ink', true) === 'auto');
check('tap from nothing saved or garbage behaves like auto', app.nextThemeSetting(null, false) === 'midnight-ink' && app.nextThemeSetting('banana', true) === 'paper-slate');
check('palette names', app.ACCENT_LABELS.apricot === 'Lo-fi' && app.ACCENT_LABELS.terracotta === 'Highlighter' && app.ACCENT_LABELS.rose === 'Old Campus' && app.ACCENT_LABELS.lavender === 'Campus Sunset');
// #459: students read Light / Dark / Auto and a Theme name; every stored value (old ones too) still finds its Theme.
check('mode words are Light and Dark', app.THEME_LABELS['paper-slate'] === 'Light' && app.THEME_LABELS['midnight-ink'] === 'Dark');
check('every Theme has a name and a swatch', app.ALL_ACCENTS.every(a => app.ACCENT_LABELS[a] && app.PALETTE_SWATCHES.some(p => p.accent === a)));
check('old flat theme values still map to a Theme', Object.values(app.LEGACY_ACCENT_THEME_MAP).every(a => app.ALL_ACCENTS.includes(a)) && app.normalizeThemeSetting('honeyed-lavender') === 'paper-slate');
// Page, ink, now card and accent. tests/settings-home.spec.ts compares them with the real tokens in a browser.
const sw = Object.fromEntries(app.PALETTE_SWATCHES.map(p => [p.accent, p.colors.join(',').toLowerCase()]));
check('Theme picture colours', sw.terracotta === '#f3f1ea,#1d2024,#25292f,#e9a00c' && sw.rose === '#eef0e4,#2e3428,#802626,#a6a159' && sw.lavender === '#eaeef2,#1d3346,#1c4286,#f37f94' && sw.apricot === '#eeebf1,#2b1f30,#501345,#b5b1d8');
check('every picture has Dark colours, a title weight and a mark', app.PALETTE_SWATCHES.every(p => p.dark.length === 4 && p.weight >= 500 && ['dot', 'sun', 'tape'].includes(p.mark)));
if (fails) { console.error(`${fails} theme check(s) failed`); process.exit(1); }
console.log('All theme auto checks passed.');
