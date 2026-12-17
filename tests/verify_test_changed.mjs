// npm run test:changed (scripts/test-changed.mjs): runs the steps CI's Tests workflow would run.
// The real test.yml is parsed, so a suite added to CI and missed here fails this check.
import fs from 'node:fs';
import { ciSteps, plan } from '../scripts/test-changed.mjs';

let fails = 0;
const check = (name, ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${msg}`}`); if (!ok) fails++; };

const yaml = fs.readFileSync('.github/workflows/test.yml', 'utf8');
const steps = ciSteps(yaml);
const names = steps.map((s) => s.script);
for (const s of ['lint', 'test', 'test:pwa-smoke', 'test:onboarding', 'test:screens', 'test:sync-flows', 'test:visual']) {
  check(`test.yml step found: ${s}`, names.includes(s), names.join(', '));
}
check('lint and npm test run on every PR', steps.filter((s) => !s.full).map((s) => s.script).join() === 'lint,test', JSON.stringify(steps));
check('each npm script exists in package.json', names.every((n) => n === 'test' || JSON.parse(fs.readFileSync('package.json', 'utf8')).scripts[n]), names.join());

const unitTests = JSON.parse(fs.readFileSync('tests/unit-tests.json', 'utf8'));
const app = plan({ yaml, files: ['whatsapp-import.js'], unitTests });
check('an app file runs the browser suites (the #659 miss)', app.scope.full && app.steps.some((s) => s.script === 'test:pwa-smoke'), JSON.stringify(app.steps));
const docs = plan({ yaml, files: ['docs/ARCHITECTURE.md', 'scripts/ship.mjs'], unitTests });
check('a tooling-only change runs lint and npm test only', !docs.scope.full && docs.steps.map((s) => s.script).join() === 'lint,test', JSON.stringify(docs.steps));

const fake = `      - run: npm run lint\n      - run: npm run test:a\n        if: steps.scope.outputs.full != 'false'\n      - run: npm ci\n      - run: npm run test:a\n        if: steps.scope.outputs.full != 'false'\n`;
check('npm ci is skipped and a repeated step runs once', JSON.stringify(ciSteps(fake)) === JSON.stringify([{ script: 'lint', full: false }, { script: 'test:a', full: true }]), JSON.stringify(ciSteps(fake)));

if (fails) { console.log(`\n${fails} check(s) failed`); process.exit(1); }
console.log('\nAll test:changed checks passed');
