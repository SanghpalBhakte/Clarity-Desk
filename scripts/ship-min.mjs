// app.js and style.css go to phones as the smaller copies jsDelivr makes (app.min.js,
// style.min.css): the same code without comments and spaces. They exist only on jsDelivr, so
// they can't be compared byte for byte with a file here. Ship runs these checks instead, before
// a page that uses them goes live. Tested by tests/verify_ship_min.mjs.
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
