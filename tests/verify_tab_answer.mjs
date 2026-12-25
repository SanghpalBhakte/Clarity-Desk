// When each part of a message in the open tab shows (tab-answer.js). Times are ms after the tap.
// Spec: docs/superpowers/specs/2026-12-25-tab-answers-design.md
import assert from 'assert';
import fs from 'fs';
import { fileURLToPath } from 'url';
// Loaded as text: Node takes a plain .js here for the old module kind.
const src = fs.readFileSync(fileURLToPath(new URL('../tab-answer.js', import.meta.url)), 'utf8');
const { timeline, digitSteps } = await import(`data:text/javascript,${encodeURIComponent(src)}`);

const parts = (tab, act) => { const { steps, total } = timeline(tab, act); return [steps.map((s) => [s.phase, s.at, s.until]), total]; };
let fails = 0;
const check = (name, fn) => { try { fn(); console.log(`ok   ${name}`); } catch (e) { fails++; console.log(`FAIL ${name}: ${e.message}`); } };

check('a mark: the number, then Undo for 8 seconds', () =>
  assert.deepEqual(parts({ say: 'DEMP 69.7%' }, true), [[['say', 600, 4000], ['do', 4000, 12000]], 12000]));
check('back over the target: number, whole bar, Undo', () =>
  assert.deepEqual(parts({ say: 'Overall 75.1%', win: 'Back above 75%' }, true), [[['say', 600, 2400], ['win', 2400, 5800], ['do', 5800, 13800]], 13800]));
check('nothing to do: it says it and goes', () =>
  assert.deepEqual(parts({ say: 'Offline' }, false), [[['say', 600, 4000]], 4000]));
check('a finished task is quicker', () =>
  assert.deepEqual(parts({ say: 'Done', sayUntil: 3000 }, true), [[['say', 600, 3000], ['do', 3000, 11000]], 11000]));
check('Retry holds for a minute', () =>
  assert.deepEqual(parts({ say: 'Not synced', hold: 60000 }, true), [[['say', 600, 4000], ['do', 4000, 64000]], 64000]));
check('a message with nothing to wait for starts at once', () =>
  assert.deepEqual(parts({ say: 'Done', lead: 0, sayUntil: 3000 }, true), [[['say', 0, 3000], ['do', 3000, 11000]], 11000]));

// The digits each column passes through, first to last.
check('digits roll up when the number rises', () =>
  assert.deepEqual(digitSteps('68.8', '69.7'), [['6'], ['8', '9'], ['.'], ['8', '9', '0', '1', '2', '3', '4', '5', '6', '7']]));
check('and down when it falls', () => assert.deepEqual(digitSteps('68.8', '66.7'), [['6'], ['8', '7', '6'], ['.'], ['8', '7']]));
check('9.5 to 10.0: a new column starts blank', () => assert.deepEqual(digitSteps('9.5', '10.0'), [['', '1'], ['9', '0'], ['.'], ['5', '6', '7', '8', '9', '0']]));
check('100.0 to 96.2 ends on 96.2', () => assert.equal(digitSteps('100.0', '96.2').map((c) => c.at(-1)).join(''), '96.2'));

if (fails) process.exit(1);
