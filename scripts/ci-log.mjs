#!/usr/bin/env node
// scripts/ci-log.mjs -- prints only the failures of a GitHub Actions run, so reading a red CI run
// does not put a 76 KB log in the agent's context (PR #659, retro 2026-12-17).
//
//   npm run test:ci-log -- <run-id>   the run's failed jobs
//   npm run test:ci-log               the latest run on the current branch
//
// Each failed job's full log is saved to test-results/ci-<job-id>.log; the failing lines (with a
// little context) are printed. Named test:* so the sandbox exclusion lets gh reach GitHub.
// Tested by tests/verify_ci_log.mjs.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const FAIL = /✘|\bFAIL\b|##\[error\]|Error:|expect\(|^\s*(?:Expected|Received):|\d+ failed\b|^\s+\d+\) \[|Timed out|ELIFECYCLE/;
const COLOUR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g'); // terminal colour codes

// Failing lines plus `around` lines of context, timestamps stripped, gaps marked with "...".
export function failures(log, around = 2) {
  const lines = log.split('\n').map((l) => l.replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z\s?/, '').replace(COLOUR, ''));
  const keep = new Set();
  lines.forEach((l, i) => {
    if (!FAIL.test(l)) return;
    for (let j = Math.max(0, i - around); j <= Math.min(lines.length - 1, i + around); j++) keep.add(j);
  });
  const out = [];
  let last = -2;
  for (const i of [...keep].sort((a, b) => a - b)) {
    if (i !== last + 1 && out.length) out.push('...');
    out.push(lines[i]);
    last = i;
  }
  return out;
}

// A run can fail with no failed job: GitHub refused it before any job started, or it was cancelled.
export function noFailedJob(run, conclusion, jobCount) {
  if (!conclusion || conclusion === 'success') return `Run ${run}: no failed job.`;
  if (!jobCount) return `Run ${run}: ${conclusion}, but no job ever started, so there is no log. Open the run on GitHub for the reason.`;
  return `Run ${run}: ${conclusion}, but no single job failed.`;
}

function gh(...args) {
  const r = spawnSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) { console.error(`gh ${args.join(' ')} failed:\n${r.stderr.trim()}`); process.exit(1); }
  return r.stdout;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let run = process.argv[2];
  if (!run) {
    const branch = spawnSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).stdout.trim();
    const runs = JSON.parse(gh('run', 'list', '--branch', branch, '--limit', '1', '--json', 'databaseId'));
    if (!runs.length) { console.error(`No CI run found for ${branch}.`); process.exit(1); }
    run = String(runs[0].databaseId);
  }
  const { jobs, conclusion } = JSON.parse(gh('run', 'view', run, '--json', 'jobs,conclusion'));
  const bad = jobs.filter((j) => j.conclusion === 'failure');
  const pending = jobs.filter((j) => j.status !== 'completed').map((j) => j.name);
  if (pending.length) console.log(`Still running: ${pending.join(', ')}`);
  if (!bad.length) { console.log(noFailedJob(run, conclusion, jobs.length)); process.exit(0); }
  fs.mkdirSync('test-results', { recursive: true });
  for (const job of bad) {
    const log = gh('api', '--allow-escape-sequences', `repos/{owner}/{repo}/actions/jobs/${job.databaseId}/logs`);
    const file = `test-results/ci-${job.databaseId}.log`;
    fs.writeFileSync(file, log);
    const failedStep = (job.steps || []).find((s) => s.conclusion === 'failure');
    console.log(`\n=== ${job.name}: failed at "${failedStep ? failedStep.name : '?'}" (full log: ${file}) ===`);
    const lines = failures(log);
    console.log(lines.length ? lines.slice(0, 120).join('\n') : '(no failing line matched; read the full log)');
    if (lines.length > 120) console.log(`... ${lines.length - 120} more line(s) in ${file}`);
  }
}
