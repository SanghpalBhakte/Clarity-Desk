// Tests workflow shape (.github/workflows/test.yml, #519): seven jobs run in parallel and a gate
// job named `test` is green only when all of them are. merge-pr and the PR page read `test`, so
// a job that drops out of the gate, a suite that drops out of every job, or a browser step that
// loses its tooling-only skip would go unnoticed without this check. No YAML library: the
// workflow keeps jobs at two spaces and steps at six, which this reads line by line.
import fs from 'fs';

let fails = 0;
const check = (name, ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${msg}`}`); if (!ok) fails++; };

// Comment lines are dropped first: a commented-out step must never satisfy a check.
const yml = fs.readFileSync('.github/workflows/test.yml', 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
const body = yml.slice(yml.indexOf('\njobs:\n') + 7);
// Each job: its key and its block of lines.
const jobs = {};
let current = null;
for (const line of body.split('\n')) {
  const m = /^ {2}([\w-]+):\s*$/.exec(line);
  if (m) { current = m[1]; jobs[current] = []; continue; }
  if (current) jobs[current].push(line);
}
const text = (job) => (jobs[job] || []).join('\n');
// Each step of a job: its lines from one "      - " to the next.
const steps = (job) => text(job).split(/\n(?= {6}- )/).filter((s) => /^ {6}- /m.test(s));

const SUITES = ['quick', 'screens', 'sync-flows-1', 'sync-flows-2', 'sync-flows-3', 'a11y-visual', 'iphone'];
check('the seven suite jobs exist', SUITES.every((j) => jobs[j]), `jobs: ${Object.keys(jobs).join(', ')}`);
check('the gate job is called test', !!jobs.test, `jobs: ${Object.keys(jobs).join(', ')}`);

const gate = text('test');
const needs = /needs:\s*\[([^\]]*)\]/.exec(gate)?.[1].split(',').map((s) => s.trim()).sort() || [];
check('test needs every suite job', JSON.stringify(needs) === JSON.stringify([...SUITES].sort()), `needs: ${needs.join(', ')}`);
check('test runs even when a suite fails (so it can go red, not skipped)', /if:\s*always\(\)/.test(gate), 'missing if: always()');
check('test fails unless every suite succeeded', /needs\.\*\.result/.test(gate) && /\[ "\$r" = success \] \|\| exit 1/.test(gate), 'gate step must read needs.*.result and exit 1 on any non-success');

// Every suite runs in exactly one job.
const RUNS = ['npm run lint', 'npm test', 'npm run test:photo-check', 'npm run test:pwa-smoke', 'npm run test:onboarding', 'npm run test:screens', 'npm run test:a11y', 'npm run test:visual', 'npm run test:iphone'];
// A suite split with Playwright's --shard runs as `npm run <suite> -- --shard=i/N`: every shard
// 1..N must run exactly once, all with the same N, and the suite must never also run unsplit.
const SHARDED = ['npm run test:sync-flows'];
for (const r of SHARDED) {
  const esc = r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const found = SUITES.flatMap((j) => [...text(j).matchAll(new RegExp(`run: ${esc} -- --shard=(\\d+)/(\\d+)\\s*$`, 'gm'))].map((m) => ({ j, i: +m[1], n: +m[2] })));
  const ns = [...new Set(found.map((s) => s.n))];
  const is = found.map((s) => s.i).sort((a, b) => a - b);
  const want = ns.length === 1 ? Array.from({ length: ns[0] }, (_, k) => k + 1) : [];
  check(`"${r}" runs every shard exactly once`, ns.length === 1 && ns[0] > 1 && JSON.stringify(is) === JSON.stringify(want), `found: ${found.map((s) => `${s.i}/${s.n} in ${s.j}`).join(', ') || 'none'}`);
  const unsplit = SUITES.filter((j) => new RegExp(`run: ${esc}\\s*$`, 'm').test(text(j)));
  check(`"${r}" never also runs unsplit`, !unsplit.length, `found in: ${unsplit.join(', ')}`);
}
for (const r of RUNS) {
  const where = SUITES.filter((j) => new RegExp(`run: ${r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'm').test(text(j)));
  check(`"${r}" runs in exactly one job`, where.length === 1, `found in: ${where.join(', ') || 'none'}`);
}

// Tooling-only PRs skip the browser: every browser step keeps the scope condition, and every
// job with browser steps works out the scope itself.
const BROWSER = /install-chromium|playwright install|test:(photo-check|pwa-smoke|onboarding|screens|sync-flows|a11y|visual|iphone)/;
for (const j of SUITES) {
  const browserSteps = steps(j).filter((s) => BROWSER.test(s));
  if (!browserSteps.length) continue;
  // ci-scope reads the PR's files from HEAD^1..HEAD: it needs the merge commit's first parent.
  check(`${j}: checks out depth 2 for ci-scope`, /fetch-depth: 2/.test(text(j)), 'missing fetch-depth: 2');
  check(`${j}: works out the scope`, /run: node scripts\/ci-scope\.mjs/.test(text(j)) && /id: scope/.test(text(j)), 'missing the ci-scope step');
  const unguarded = browserSteps.filter((s) => !/if: steps\.scope\.outputs\.full != 'false'/.test(s));
  check(`${j}: every browser step skips on a tooling-only PR`, !unguarded.length, `unguarded: ${unguarded.map((s) => s.trim().split('\n')[0]).join(' | ')}`);
}

// Failure reports: one per job, each under its own name.
const names = SUITES.map((j) => /name: (playwright-report[\w-]*)/.exec(text(j))?.[1]).filter(Boolean);
check('every suite job uploads its report on failure', names.length === SUITES.length, `found: ${names.join(', ')}`);
check('report names are all different', new Set(names).size === names.length, `found: ${names.join(', ')}`);

// Every browser test file runs in CI. The suites list their files by hand in package.json, and
// 19 files once sat in no list at all, so CI never ran them (found 2026-12-09).
// Only post-deploy-smoke checks the live sites, so it runs at ship time (test:smoke), not here.
const NOT_IN_CI = { 'post-deploy-smoke.spec.ts': 'checks the live sites; ship runs it' };
const scripts = JSON.parse(fs.readFileSync('package.json', 'utf8')).scripts;
const ciScripts = SUITES.flatMap((j) => [...text(j).matchAll(/run: npm run ([\w:-]+)(?: -- --shard=\d+\/\d+)?\s*$/gm)].map((m) => m[1]));
const ciText = ciScripts.map((s) => scripts[s] || '').join(' ');
const specs = fs.readdirSync('tests').filter((f) => f.endsWith('.spec.ts'));
const missing = specs.filter((f) => !NOT_IN_CI[f] && !ciText.includes(`tests/${f}`));
check('every tests/*.spec.ts runs in a CI suite', !missing.length, `add to a suite in package.json: ${missing.join(', ')}`);
const stale = Object.keys(NOT_IN_CI).filter((f) => !specs.includes(f));
check('the not-in-CI list names only files that exist', !stale.length, `gone: ${stale.join(', ')}`);

// Every tests/verify_*.mjs runs too: in npm test (tests/unit-tests.json) or a CI suite script.
// verify_semester_local.mjs sat in neither and only ran by hand (found 2026-12-20, #668).
// The photo kits read real photos and, with --proxy, the online reader, so they stay manual.
const NODE_NOT_IN_CI = {
  'verify_ocr_test_kit.mjs': 'photo kit, run by hand (npm run test:ocr-kit)',
  'verify_attendance_test_kit.mjs': 'photo kit, run by hand (npm run test:attendance-kit)',
};
const unitList = JSON.parse(fs.readFileSync('tests/unit-tests.json', 'utf8'));
const verifyFiles = fs.readdirSync('tests').filter((f) => /^verify_.*\.mjs$/.test(f));
const unrun = verifyFiles.filter((f) => !NODE_NOT_IN_CI[f] && !unitList.includes(`tests/${f}`) && !ciText.includes(`tests/${f}`));
check('every tests/verify_*.mjs runs in npm test or a CI suite', !unrun.length, `add to tests/unit-tests.json: ${unrun.join(', ')}`);
const staleNode = Object.keys(NODE_NOT_IN_CI).filter((f) => !verifyFiles.includes(f));
check('the node not-in-CI list names only files that exist', !staleNode.length, `gone: ${staleNode.join(', ')}`);

if (fails) process.exit(1);
console.log('CI job shape checks passed.');
