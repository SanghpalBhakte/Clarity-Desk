// CI scope (docs/superpowers/specs/2026-11-29-cheaper-ci.md): a pull request whose every changed
// file is tooling runs the quick suite (lint + npm test); anything else, any other event, or any
// doubt runs the full suite. A wrong "quick" would skip the browser tests, so the full cases
// matter most here.
import { decide } from '../scripts/ci-scope.mjs';

let fails = 0;
const check = (name, ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${msg}`}`); if (!ok) fails++; };
const expect = (name, input, full) => {
  const r = decide(input);
  check(name, r.full === full, `got ${r.full ? 'full' : 'quick'} (${r.reason}), want ${full ? 'full' : 'quick'}`);
};
const UNIT = ['tests/verify_bash_guard.mjs', 'tests/verify_x.mjs', 'tests/messy-desk.mjs'];
const pr = (...files) => ({ event: 'pull_request', files, unitTests: UNIT });

// Quick: every file is tooling.
expect('docs only, any file type (docs/** is not published)', pr('docs/ARCHITECTURE.md', 'docs/superpowers/specs/assets/a.png'), false);
expect('a .md anywhere', pr('GLOSSARY.md', 'ai-proxy/README.md', '.claude/skills/ship/SKILL.md'), false);
expect('scripts', pr('scripts/merge-when-ready.mjs', 'scripts/ui-council/shoot.mjs'), false);
expect('hooks and skills', pr('.claude/hooks/bash-guard.mjs'), false);
expect('unit tests and their list', pr('tests/verify_bash_guard.mjs', 'tests/unit-tests.json'), false);
expect('a mix of quick files', pr('docs/a.md', 'scripts/ship.mjs', 'tests/verify_x.mjs'), false);

// Full: any app, browser-test, CI or unknown file.
for (const f of ['app.js', 'style.css', 'index.html', 'data.js', 'sw.js', 'manifest.json', 'firebase.json',
  'package.json', 'package-lock.json', 'playwright.config.ts', 'tests/polish.spec.ts', 'tests/messy-desk.mjs',
  'tests/serve.mjs', 'tests/run-all.mjs', '.github/workflows/test.yml', 'lazy/ask-desk.js', 'icons/icon.png',
  '.gitignore', 'scripts/ci-scope.mjs', 'tests/verify_x.js']) {
  expect(`full: ${f}`, pr(f), true);
  expect(`full: ${f} beside a quick file`, pr('docs/a.md', f), true);
}

// Full: a verify_*.mjs file npm test does not run (it may drive a browser), or a helper that is on
// the npm test list but is not a verify_* file.
expect('full: verify file npm test does not run', pr('tests/verify_scan_photo_check.mjs'), true);
expect('full: listed helper that is not verify_*', pr('tests/messy-desk.mjs'), true);
expect('full: verify file with no npm test list', { event: 'pull_request', files: ['tests/verify_x.mjs'] }, true);

// Full: any doubt.
expect('full: push event', { event: 'push', files: ['docs/a.md'] }, true);
expect('full: manual run', { event: 'workflow_dispatch', files: ['docs/a.md'] }, true);
expect('full: no event', { files: ['docs/a.md'] }, true);
expect('full: no files', pr(), true);
expect('full: git failed', { event: 'pull_request', files: null }, true);

if (fails) process.exit(1);
console.log('CI scope checks passed.');
