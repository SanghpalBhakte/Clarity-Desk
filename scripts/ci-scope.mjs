#!/usr/bin/env node
// scripts/ci-scope.mjs -- decides whether a CI run needs the browser suites (spec:
// docs/superpowers/specs/2026-11-29-cheaper-ci.md). A pull request whose every changed file is
// tooling runs quick (lint + npm test); anything else, any other event, or any doubt runs full.
//
//   node scripts/ci-scope.mjs   in test.yml after a checkout with fetch-depth 2: reads the PR's
//                               files from its merge commit (HEAD^1..HEAD), writes full=true|false
//                               to $GITHUB_OUTPUT and prints why.
// Tested by tests/verify_ci_scope.mjs.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// Tooling no browser test, app file or published file reads. This file is not on the list: a
// change to the rules gets the full run. Each entry is explained in the spec.
const QUICK = [
  /^docs\//,
  /\.md$/,
  /^scripts\/(?!ci-scope\.mjs$)/,
  /^\.claude\//,
  /^tests\/unit-tests\.json$/,
];

// unitTests: the files npm test runs (tests/unit-tests.json). A tests/verify_*.mjs file is quick
// only when npm test runs it: some (verify_scan_photo_check.mjs) drive a browser instead.
export function decide({ event, files, unitTests = [] }) {
  if (event !== 'pull_request') return { full: true, reason: `event is ${event || 'unknown'}, not a pull request` };
  if (!Array.isArray(files)) return { full: true, reason: 'could not list the changed files' };
  if (!files.length) return { full: true, reason: 'no changed files listed' };
  const other = files.filter((f) => !QUICK.some((re) => re.test(f)) && !(/^tests\/verify_[^/]+\.mjs$/.test(f) && unitTests.includes(f)));
  if (other.length) return { full: true, reason: `${other.length} file(s) need the browser suites, e.g. ${other[0]}` };
  return { full: false, reason: `all ${files.length} changed file(s) are tooling` };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // --no-renames lists both paths of a moved file, so moving a spec into docs/ is not "docs only".
  const r = spawnSync('git', ['diff', '--name-only', '--no-renames', 'HEAD^1', 'HEAD'], { encoding: 'utf8' });
  const files = r.status === 0 ? r.stdout.split('\n').filter(Boolean) : null;
  let unitTests = [];
  try { unitTests = JSON.parse(fs.readFileSync('tests/unit-tests.json', 'utf8')); } catch { /* none: verify_* files then count as full */ }
  const { full, reason } = decide({ event: process.env.GITHUB_EVENT_NAME, files, unitTests });
  console.log(`CI scope: ${full ? 'full' : 'quick'} (${reason})`);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `full=${full}\n`);
}
