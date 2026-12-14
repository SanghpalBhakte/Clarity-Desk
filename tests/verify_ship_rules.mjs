// scripts/ship-rules.mjs (retro 2026-12-15): ship deploys Hosting only, so a firestore.rules
// change merged through a PR (#636) goes out in the repo but not in Firebase. Ship says so.
import { livePin, rulesWarning } from '../scripts/ship-rules.mjs';

let fails = 0;
const check = (name, ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${msg}`}`); if (!ok) fails++; };

const A = 'a'.repeat(40);
const page = `<script src="https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@${A}/app.js?v=1"></script>`;

check('reads the commit the live page loads', livePin(page) === A, livePin(page));
check('no jsDelivr link, no commit', livePin('<html></html>') === null, 'found one');
check('unchanged rules say nothing', rulesWarning(A, false) === null, rulesWarning(A, false));
const changed = rulesWarning(A, true) || '';
check('changed rules name the deploy command', changed.includes('firebase deploy --only firestore:rules'), changed);
check('changed rules name the commit compared with', changed.includes(A.slice(0, 7)), changed);
const unknown = rulesWarning(A, null) || '';
check('a comparison that could not run is not silent', unknown.includes('Could not check') && unknown.includes('firestore:rules'), unknown);

process.exit(fails ? 1 : 0);
