#!/usr/bin/env node
// scripts/ci-minutes.mjs -- this month's GitHub Actions minutes against GitHub Free's 2,000.
// Running out turns Actions off for the account until the 1st, which stops every merge and ship.
//
//   node scripts/ci-minutes.mjs   prints the minutes; exits 1 at 75% of the limit or more.
//
// Exact when the gh login can read the billing report (needs the `user` scope: on the Mac).
// Otherwise (the cloud weekly routine) an estimate: this repo's run times, each rounded up to a
// minute; the runs API returns at most 1,000 runs, so a very busy month reads low.
// merge-pr calls readMinutes() when no CI checks appear. Tested by tests/verify_ci_minutes.mjs.

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const LIMIT = 2000;
export const WARN_AT = 0.75;

// Billing report JSON -> Actions minutes of every repo (the limit is per account), or null.
export function fromBilling(report) {
  if (!Array.isArray(report?.usageItems)) return null;
  const items = report.usageItems.filter((i) => i.product === 'actions' && i.unitType === 'Minutes');
  return Math.round(items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0));
}

// Lines of "<run_started_at>\t<updated_at>" -> minutes, each run rounded up as GitHub bills it.
export function fromRuns(tsv) {
  return tsv.split('\n').reduce((sum, line) => {
    const [start, end] = line.split('\t').map((s) => Date.parse(s));
    return Number.isFinite(start) && Number.isFinite(end) && end > start ? sum + Math.ceil((end - start) / 60000) : sum;
  }, 0);
}

const gh = (...argv) => { const r = spawnSync('gh', argv, { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : null; };

// { minutes, exact } for the current UTC month; minutes is null when neither source answers.
export function readMinutes(now = new Date()) {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  const login = gh('api', 'user', '--jq', '.login');
  const report = login && gh('api', `users/${login}/settings/billing/usage?year=${year}&month=${month}`);
  if (report) {
    const minutes = fromBilling(JSON.parse(report));
    if (minutes !== null) return { minutes, exact: true };
  }
  const repo = gh('repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner');
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const runs = repo && gh('api', '--paginate', `repos/${repo}/actions/runs?per_page=100&created=>=${first}`, '--jq', '.workflow_runs[] | [.run_started_at, .updated_at] | @tsv');
  return runs === null ? { minutes: null, exact: false } : { minutes: fromRuns(runs), exact: false };
}

export function describe({ minutes, exact }) {
  if (minutes === null) return 'Actions minutes this month: unknown (gh could not read billing or runs)';
  const pct = Math.round((minutes / LIMIT) * 100);
  return `Actions minutes this month: ${exact ? '' : 'about '}${minutes} of ${LIMIT} (${pct}%${exact ? '' : ', estimated from this repo\'s runs'})`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const m = readMinutes();
  console.log(describe(m));
  if (m.minutes !== null && m.minutes >= LIMIT * WARN_AT) {
    console.log(`Warning: past ${WARN_AT * 100}%. Actions turns off for the account at ${LIMIT} until the 1st; keep PRs few and tooling-only where possible.`);
    process.exit(1);
  }
}
