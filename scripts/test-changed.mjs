#!/usr/bin/env node
// scripts/test-changed.mjs -- runs locally what CI's Tests workflow will run for this branch, so a
// push is not the first time a suite sees the change (PR #659 went red on paste-circular.spec.ts,
// which sits in test:pwa-smoke, after only lint + npm test + test:visual ran; retro 2026-12-17).
//
//   npm run test:changed       files changed against origin/main (committed, staged, unstaged and
//                              untracked) go through the same rule as CI (scripts/ci-scope.mjs);
//                              the npm steps come from .github/workflows/test.yml, so a suite
//                              added to CI is picked up here with no edit. Runs every step, then
//                              lists the ones that failed; exit 1 if any did.
//
// Named test:* so `npm run test:changed` matches the sandbox exclusion (Chromium can launch).
// Tested by tests/verify_test_changed.mjs.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { decide } from './ci-scope.mjs';

// The npm steps of test.yml, in order. `full` marks a step CI skips on a tooling-only PR
// (the `if: steps.scope.outputs.full != 'false'` line right after it).
// A suite CI splits with `-- --shard=1/3` is listed once and runs whole here.
export function ciSteps(yaml) {
  const lines = yaml.split('\n');
  const steps = [];
  lines.forEach((line, i) => {
    const m = line.match(/^\s*-\s*run:\s*npm (?:run (\S+)|(test))(?:\s+--\s+--shard=\d+\/\d+)?\s*$/);
    if (!m) return;
    const script = m[1] || m[2];
    const full = /steps\.scope\.outputs\.full\s*!=\s*'false'/.test(lines[i + 1] || '');
    if (!steps.some((s) => s.script === script)) steps.push({ script, full });
  });
  return steps;
}

export function plan({ yaml, files, unitTests }) {
  const scope = decide({ event: 'pull_request', files, unitTests });
  const steps = ciSteps(yaml).filter((s) => scope.full || !s.full);
  return { scope, steps };
}

function changedFiles() {
  const git = (...args) => {
    const r = spawnSync('git', args, { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr.trim()}`);
    return r.stdout.split('\n').filter(Boolean);
  };
  return [...new Set([
    ...git('diff', '--name-only', '--no-renames', 'origin/main...HEAD'),
    ...git('diff', '--name-only', '--no-renames', 'HEAD'),
    ...git('ls-files', '--others', '--exclude-standard'),
  ])];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = changedFiles();
  if (!files.length) { console.log('No files changed against origin/main: nothing to run.'); process.exit(0); }
  const yaml = fs.readFileSync('.github/workflows/test.yml', 'utf8');
  const unitTests = JSON.parse(fs.readFileSync('tests/unit-tests.json', 'utf8'));
  const { scope, steps } = plan({ yaml, files, unitTests });
  console.log(`${files.length} changed file(s); CI scope: ${scope.full ? 'full' : 'quick'} (${scope.reason})`);
  console.log(`Steps: ${steps.map((s) => s.script).join(', ')}\n`);
  const failed = [];
  for (const { script } of steps) {
    console.log(`\n=== npm run ${script} ===`);
    const r = spawnSync('npm', ['run', script], { stdio: 'inherit' });
    if (r.status !== 0) failed.push(script);
  }
  console.log(failed.length ? `\nFAILED: ${failed.map((s) => `npm run ${s}`).join(', ')}` : `\nAll ${steps.length} step(s) passed.`);
  process.exit(failed.length ? 1 : 0);
}
