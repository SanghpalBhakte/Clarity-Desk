// app.js and style.css go to phones as the smaller copies jsDelivr makes (app.min.js,
// style.min.css): the same code without comments and spaces. They exist only on jsDelivr, so
// they can't be compared byte for byte with a file here. Ship runs these checks instead, before
// a page that uses them goes live. Asking jsDelivr for every app file is at the end of this file. Tested by tests/verify_ship_min.mjs.
import { spawnSync } from 'node:child_process';

export const MIN_FILES = ['app.js', 'style.css'];
export const minName = (f) => f.replace(/\.(js|css)$/, '.min.$1');
// app.min.js -> app.js; any other name stays as it is.
export const fullName = (f) => MIN_FILES.find((x) => minName(x) === f) || f;

const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const names = (s, re) => new Set([...s.matchAll(re)].map((m) => m[1]));
const missing = (full, min, re) => { const has = names(min, re); return [...names(full, re)].filter((n) => !has.has(n)); };
const list = (a) => a.slice(0, 5).join(', ') + (a.length > 5 ? ` and ${a.length - 5} more` : '');

// '' when `min` is a whole smaller copy of `full` (file f at commit sha), else what is wrong.
export function badMinCopy(f, sha, full, min) {
  if (!min.slice(0, 600).includes(`@${sha}/${f}`)) return `not made from ${f} at commit ${sha.slice(0, 7)}`;
  let lost;
  if (f.endsWith('.js')) {
    const r = spawnSync(process.execPath, ['--input-type=module', '--check', '-'], { input: min, encoding: 'utf8' });
    if (r.status !== 0) return 'does not parse (cut short?)';
    const code = full.replace(/^\s*\/\/.*$/gm, '');
    lost = [...missing(code, min, /\bwindow\.([\w$]+)\s*=(?!=)/g), ...missing(code, min, /import\(\s*['"]\.\/([^'"]+)['"]/g)];
  } else {
    const a = noComments(full), b = noComments(min);
    if (b.split('{').length !== b.split('}').length) return 'cut short (a bracket is left open)';
    lost = [...missing(a, b, /(\.[a-zA-Z_][\w-]*)/g), ...missing(a, b, /(--[\w-]+)\s*:/g)];
  }
  return lost.length ? `lost ${list(lost)}` : '';
}

// Does jsDelivr serve exactly the committed files? jsDelivr saves a 404 for 24 hours, so a file asked
// for seconds after the push can stay "missing" all day (v368). So each file gets 3 normal tries, and
// one that still gives 404 is purged and asked for again. Only a 404 is ever purged: wrong content
// must stop the ship.
const TRIES = 3, TRY_WAIT = 5000, PURGES = 3, PURGE_WAIT = 20000, LIMIT = 120000;
const NET = { fetch: (url, timeout) => fetch(url, { signal: AbortSignal.timeout(timeout) }), wait: (ms) => new Promise((res) => setTimeout(res, ms)), now: Date.now };

// null when the file is right, else { name, why, purge }: purge is the address to open after a 404.
async function tryCdn(url, name, wrong, net) {
  const purge = url.replace('//cdn.', '//purge.');
  const end = net.now() + LIMIT;
  const left = () => end - net.now();
  const get = (u) => net.fetch(u, Math.min(30000, left()));
  let why = '', status = 0, saved404 = false, purgeWhy = '';   // saved404: its last answer was a 404
  const right = async () => {
    try {
      const r = await get(url);
      status = r.status;
      saved404 = status === 404;
      why = r.ok ? wrong(await r.text()) : `HTTP ${r.status}`;
    } catch (err) { status = 0; why = err.message; }
    return !why;
  };
  for (let i = 0; i < TRIES && left() > 0; i++) {
    if (i) await net.wait(TRY_WAIT);
    if (await right()) return null;
  }
  if (status === 404) {
    // After a purge, a dropped connection or a 5xx is asked again without another purge.
    for (let i = 0; i < PURGES && status !== 200 && left() > 0; i++) {
      if (status === 404) {
        try { const r = await get(purge); purgeWhy = r.ok ? '' : `HTTP ${r.status}`; } catch (err) { purgeWhy = err.message; }
      }
      await net.wait(Math.max(0, Math.min(PURGE_WAIT, left())));
      if (left() <= 0) break;
      if (await right()) return null;
    }
  }
  return { name, why: why + (purgeWhy ? `; purge: ${purgeWhy}` : ''), purge: saved404 ? purge : '' };
}

// '' when every file is right, else the message to stop the ship with. committed(f) is the file's
// text at commit sha. All files are checked at once, so the limit holds for the whole check.
export async function cdnProblem(cdn, sha, files, committed, net = NET) {
  const bad = (await Promise.all(files.flatMap((f) => {
    const want = committed(f);
    const tries = [tryCdn(`${cdn}${sha}/${f}`, f, (got) => (got === want ? '' : 'content differs'), net)];
    if (MIN_FILES.includes(f)) tries.push(tryCdn(`${cdn}${sha}/${minName(f)}`, minName(f), (got) => badMinCopy(f, sha, want, got), net));
    return tries;
  }))).filter(Boolean);
  if (!bad.length) return '';
  const purges = bad.map((b) => b.purge).filter(Boolean);
  return `jsDelivr does not serve ${bad.map((b) => `${b.name} (${b.why})`).join(', ')} for commit ${sha.slice(0, 7)}.\n` +
    '  The commit is pushed but NOT deployed; the live site is unchanged. ' +
    (purges.length ? `jsDelivr can keep a 404 for a day, so open each of these, then run npm run ship again:\n${purges.map((u) => `  ${u}`).join('\n')}`
      : 'Run npm run ship again in a few minutes.');
}
