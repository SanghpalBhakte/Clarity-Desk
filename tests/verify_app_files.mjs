// App file addresses (docs/adr/0001-local-app-files-fallback.md): ship points index.html, 404.html
// and sw.js at the jsDelivr copy of the app files, or, with --local-files, at this site's own copy
// (for when jsDelivr cannot read the repo). This checks the two rewrites in scripts/app-files.mjs
// on the real pages: local and back gives the same bytes, and local mode names every file the way
// the browser will request it.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { toLocal, toCdn, modeOf, CDN, CDN_FILES, VERSIONED } from '../scripts/app-files.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fails = 0;
const check = (name, ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${msg}`}`); if (!ok) fails++; };

const PAGES = ['index.html', '404.html', 'sw.js'];
const pages = Object.fromEntries(PAGES.map((f) => [f, read(f)]));
const ver = Number((pages['sw.js'].match(/clarity-desk-v(\d+)/) || [])[1]);
const mode = modeOf(Object.values(pages));
check('the committed pages are in one mode', mode.ok, mode.why);

const sha = mode.sha || 'a'.repeat(40);
const cdnPages = mode.local ? Object.fromEntries(PAGES.map((f) => [f, toCdn(pages[f], sha)])) : pages;
const localPages = Object.fromEntries(PAGES.map((f) => [f, toLocal(cdnPages[f], ver)]));

for (const f of PAGES) {
  check(`${f}: local and back gives the same bytes`, toCdn(localPages[f], sha) === cdnPages[f], 'the round trip changed the file');
  check(`${f}: local mode has no jsDelivr app file left`, !localPages[f].includes('cdn.jsdelivr.net/gh/'), 'a jsDelivr address is left');
}
const local = modeOf(Object.values(localPages));
check('local mode reads as local', local.ok && local.local, local.why);
const back = modeOf(PAGES.map((f) => toCdn(localPages[f], sha)));
check('back reads as one jsDelivr commit', back.ok && !back.local && back.sha === sha, back.why);

// The browser asks for app.js and style.css as written in index.html (?v=N); everything else
// comes through app.js's imports, which carry no ?v=. sw.js must precache those exact spellings.
const sw = localPages['sw.js'];
for (const f of CDN_FILES) {
  const want = VERSIONED.includes(f) ? `'./${f}?v=${ver}'` : `'./${f}'`;
  check(`sw.js precaches ${want}`, sw.includes(want), 'missing');
}
const html = localPages['index.html'];
check('index.html loads ./app.js?v=N', html.includes(`<script type="module" src="./app.js?v=${ver}"`), 'script tag not rewritten');
check('index.html loads ./style.css?v=N', html.includes(`<link rel="stylesheet" href="./style.css?v=${ver}"`), 'stylesheet not rewritten');
check('index.html preloads ./data.js without ?v= (app.js imports it that way)', html.includes('<link rel="modulepreload" href="./data.js" />'), 'data.js preload not rewritten');

// The service worker must still treat the local names as the app shell.
const core = (sw.match(/const isCoreAsset = ([^;]+);/) || [])[1];
const isCore = core && (0, eval)(core);
check('isCoreAsset found in sw.js', !!isCore, 'the isCoreAsset line moved; update this test');
if (isCore) {
  for (const u of [`./app.js?v=${ver}`, `./style.css?v=${ver}`, './data.js', './index.html', `${CDN}${sha}/app.js`, `${CDN}${sha}/data.js`, `${CDN}${sha}/style.css`]) {
    check(`isCoreAsset: ${u}`, isCore(u) === true, 'not treated as the app shell');
  }
  for (const u of ['./scanners.js', './icon-192.png', `${CDN}${sha}/scanners.js`]) check(`not core: ${u}`, isCore(u) === false, 'treated as the app shell');
}

// Mixed or unknown states must be refused, never guessed.
const mixed = modeOf([toLocal(pages['index.html'], ver), cdnPages['sw.js']]);
check('a mix of local and jsDelivr is refused', !mixed.ok, 'accepted');
check('two jsDelivr commits are refused', !modeOf([cdnPages['sw.js'], toCdn(localPages['index.html'], 'b'.repeat(40))]).ok, 'accepted');

if (fails) process.exit(1);
console.log('App file address checks passed.');
