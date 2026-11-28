// Where index.html, 404.html and sw.js load the app files from (docs/adr/0001-local-app-files-fallback.md).
// Normally the jsDelivr copy pinned to a commit; with `npm run ship -- --local-files`, this site's
// own copy, for when jsDelivr cannot read the repo. Used by scripts/ship.mjs and
// tests/verify_app_files.mjs.
export const CDN = 'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@';
export const CDN_FILES = ['app.js', 'style.css', 'data.js', 'desk-assistant.js', 'scanners.js', 'timetable-ocr.js', 'whatsapp-import.js', 'syllabus-ui.js', 'vault-ui.js', 'deadline-import.js', 'welcome-tour.js'];
// index.html requests these two with ?v=N. The rest arrive through app.js's imports
// ('./data.js', './scanners.js', ...), which carry no ?v=, so sw.js must precache them bare.
export const VERSIONED = ['app.js', 'style.css'];

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const FILES = CDN_FILES.map(esc).join('|');
const CDN_RE = new RegExp(`${esc(CDN)}([0-9a-f]{40})/(${FILES})(?=['"])`, 'g');
const LOCAL_RE = new RegExp(`\\./(${FILES})(?:\\?v=\\d+)?(?=['"])`, 'g');

// jsDelivr address -> this site's copy, spelled the way the browser will request it.
export const toLocal = (text, ver) => text.replace(CDN_RE, (_, _sha, f) => `./${f}${VERSIONED.includes(f) ? `?v=${ver}` : ''}`);
// This site's copy -> the jsDelivr copy at `sha`.
export const toCdn = (text, sha) => text.replace(LOCAL_RE, (_, f) => `${CDN}${sha}/${f}`);

// Which mode the pages are in. Exactly one jsDelivr commit, or none at all with local
// addresses; anything else (a mix, two commits, neither) is refused.
export function modeOf(texts) {
  const all = texts.join('\n');
  const shas = new Set([...all.matchAll(CDN_RE)].map((m) => m[1]));
  const local = [...all.matchAll(LOCAL_RE)].length > 0;
  if (local && shas.size) return { ok: false, why: 'the pages load some app files from jsDelivr and some from this site' };
  if (local) return { ok: true, local: true };
  if (shas.size === 1) return { ok: true, local: false, sha: [...shas][0] };
  return { ok: false, why: `expected one jsDelivr commit, found ${shas.size}` };
}
