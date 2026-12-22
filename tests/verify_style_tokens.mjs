// Polish guard (#459, docs/POLISH.md): new colours, type sizes and motion come from tokens, not loose values.
// Counts raw hex colours and raw "font-size: Npx" used directly in a property of style.css (defining a
// --token is always fine). The counts may go down, never up. When a cleanup lowers one, lower the
// number here in the same PR.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MAX = { hex: 42, fontPx: 72, transitionAll: 0, looseSpeeds: 12 };

const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const decls = css.split(/[;{}]/).map((d) => d.trim()).filter((d) => d.includes(':') && !d.startsWith('--') && !d.startsWith('@'));
const hex = decls.flatMap((d) => d.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length;
const fontPx = decls.filter((d) => /^font-size\s*:\s*[\d.]+px/.test(d)).length;
// Motion ("Motion" in docs/POLISH.md): transitions name what they animate, and take their speed from --motion-*.
const transitions = decls.filter((d) => /^transition(-duration)?\s*:/.test(d));
const transitionAll = transitions.filter((d) => /^transition\s*:\s*all\b/.test(d)).length;
const looseSpeeds = transitions.flatMap((d) => d.match(/(?<![\w.-])(?!0m?s\b)\d*\.?\d+m?s\b/g) || []).length;

let fails = 0;
const check = (name, ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${msg}`}`); if (!ok) fails++; };
check('raw hex colours do not grow', hex <= MAX.hex, `${hex} > ${MAX.hex}. Use a --c2-* or Theme token instead of a new hex value.`);
check('raw px font sizes do not grow', fontPx <= MAX.fontPx, `${fontPx} > ${MAX.fontPx}. Use one of the agreed sizes through a token or an existing rule.`);
check('no "transition: all"', transitionAll <= MAX.transitionAll, `${transitionAll} found. Name the properties that change (see .filter-chip).`);
check('loose transition speeds do not grow', looseSpeeds <= MAX.looseSpeeds, `${looseSpeeds} > ${MAX.looseSpeeds}. Use var(--motion-fast | --motion-base | --motion-slow).`);
if (hex < MAX.hex || fontPx < MAX.fontPx || looseSpeeds < MAX.looseSpeeds) console.log(`note: counts fell to hex ${hex}, font-size px ${fontPx}, loose speeds ${looseSpeeds}; lower MAX in this file.`);
if (fails) process.exit(1);
console.log('Style token checks passed.');
