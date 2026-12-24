#!/usr/bin/env node
// scripts/merge-when-ready.mjs -- merge one of Claude's own PRs once it is safe, then bring main up to date.
//
//   npm run merge-pr -- 448             wait for CI, check the rules, merge, pull main
//                                       (on another branch: main moves forward, you stay put)
//   npm run merge-pr -- 448 449 450     the same for each PR in turn; one that cannot merge is
//                                       skipped with its reason, the rest carry on, a summary ends it
//   npm run merge-pr -- 448 --dry-run   same checks, merges nothing
//
// The rules are the ones in CLAUDE.md (Git safety): a `claude/*` branch, not a draft (it waits
// up to 30 minutes for `gh pr ready`), not Dependabot's, CI (`test`) green on the latest
// commit, no merge conflict, no unresolved review thread, and the branch has main's latest commit (Tests runs on PRs only). It waits
// for CI to register and finish (gh's own --watch quits early), stops at the first broken
// rule and says which one. A branch behind main is updated (GitHub's "Update branch", a merge
// commit) and CI is awaited on that new commit, up to 3 times. Never force-pushes or resets.
//
// decide() holds every rule: it reads one snapshot of the PR and says wait, update, merge or stop.
// mergeOne() only gathers snapshots and acts; runBatch() runs the PRs in turn. decide(),
// afterUpdate(), bucketOf() and runBatch() are tested by tests/verify_merge_pr.mjs.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const WAIT_FOR_CHECKS_MS = 3 * 60 * 1000;   // CI can take a minute to show up after a push
const WAIT_FOR_GREEN_MS = 20 * 60 * 1000;
const WAIT_FOR_READY_MS = 30 * 60 * 1000;   // a draft PR: its review is still running
const POLL_MS = 20 * 1000;
const MERGEABLE_POLL_MS = 5 * 1000;          // GitHub needs a moment to work out mergeability
const WAIT_FOR_MERGEABLE_MS = 30 * 1000;
const MAX_UPDATES = 3;                       // main keeps moving: give up rather than chase it forever
const HEAD_MOVE_POLLS = 12;                  // × MERGEABLE_POLL_MS: about a minute for GitHub to move the head

// snap: { pr: {number,state,isDraft,headRefName,headRefOid,baseRefName,author}, pinnedOid, behind,
//         checks: [{name,bucket}], mergeable, mergeStateStatus, unresolvedThreads, waitedMs,
//         mergeableWaitedMs (time since GitHub first said UNKNOWN), updates (branch updates so far) }
// pinnedOid is the head commit merge-pr started with, or its own latest update: CI must be green
// on exactly that commit. waitedMs counts from the start or the latest update.
// Returns { action: 'wait', reason, ms } | { action: 'update', reason } | { action: 'merge', reason }
//       | { action: 'stop', reason }.
export function decide(snap) {
  const { pr, checks = [], waitedMs = 0 } = snap;
  const stop = (reason) => ({ action: 'stop', reason });
  const wait = (reason, ms = POLL_MS) => ({ action: 'wait', reason, ms });

  if (pr.state !== 'OPEN') return stop(`it is ${pr.state}`);
  // Claude opens PRs as drafts and runs `gh pr ready` once the review fixes are pushed (#527
  // merged mid-review). Pushes are expected meanwhile: mergeOne() follows the head until then.
  if (pr.isDraft) {
    if ((snap.draftWaitedMs || 0) > WAIT_FOR_READY_MS) return stop('still a draft after 30 minutes: run `gh pr ready` once its review is done, then merge-pr again');
    return wait('it is a draft: waiting for `gh pr ready` (review still running)');
  }
  if (!pr.headRefName.startsWith('claude/')) return stop(`branch "${pr.headRefName}" is not a claude/* branch`);
  if (/dependabot/i.test(pr.author?.login || '')) return stop('Dependabot PRs are never merged here');
  if (pr.baseRefName !== 'main') return stop(`it targets ${pr.baseRefName}, not main`);
  // A push during the wait would be untested: green checks then belong to another commit.
  if (pr.headRefOid !== snap.pinnedOid) return stop('the branch got a new commit while CI ran: run merge-pr again for its checks');
  // Before updating or waiting: the fix is a new commit, so CI on this one is wasted (#709 and #715
  // each waited out all of CI first).
  if (snap.unresolvedThreads) return stop(`${snap.unresolvedThreads} review thread(s) unresolved`);
  // Tests runs on PRs only, so main gets exactly what CI tested only if the branch already has
  // main's latest commit.
  if (typeof snap.behind !== 'number') return stop('could not tell whether the branch has main\'s latest commit');
  // Behind beats waiting or a red run: CI on a stale branch proves nothing about the merge.
  if (snap.behind > 0) {
    if ((snap.updates || 0) >= MAX_UPDATES) return stop(`the branch is still ${snap.behind} commit(s) behind main after updating it ${MAX_UPDATES} times; run merge-pr again when main is quieter`);
    return { action: 'update', reason: `the branch is ${snap.behind} commit(s) behind main: updating it (CI reruns on the new commit)` };
  }

  const failed = checks.filter((c) => c.bucket === 'fail' || c.bucket === 'cancel');
  if (failed.length) return stop(`CI failed: ${failed.map((c) => c.name).join(', ')}`);
  const pending = checks.filter((c) => c.bucket === 'pending');
  if (!checks.length) {
    // Seen on 2026-11-29: GitHub flagged the account, which turned Actions off.
    if (waitedMs > WAIT_FOR_CHECKS_MS) return stop('no CI checks appeared after 3 minutes; check that Actions is on (repo Settings > Actions) and the account is not flagged');
    return wait('waiting for CI to start');
  }
  if (pending.length) {
    if (waitedMs > WAIT_FOR_GREEN_MS) return stop(`CI still pending after 20 minutes: ${pending.map((c) => c.name).join(', ')}`);
    return wait(`waiting for ${pending.map((c) => c.name).join(', ')}`);
  }
  // Other checks (GitGuardian) can finish before Tests even registers on a fresh commit.
  if (!checks.some((c) => c.name === 'test')) {
    if (waitedMs > WAIT_FOR_CHECKS_MS) return stop('no "test" check appeared after 3 minutes');
    return wait('waiting for the "test" check to start');
  }
  if (!checks.some((c) => c.name === 'test' && c.bucket === 'pass')) return stop('the "test" check did not pass');

  if (snap.mergeable === 'UNKNOWN') {
    if ((snap.mergeableWaitedMs || 0) > WAIT_FOR_MERGEABLE_MS) return stop(`mergeable is UNKNOWN (${snap.mergeStateStatus})`);
    return wait('waiting for GitHub to work out mergeability', MERGEABLE_POLL_MS);
  }
  if (snap.mergeable !== 'MERGEABLE') return stop(`mergeable is ${snap.mergeable} (${snap.mergeStateStatus})`);
  return { action: 'merge', reason: `CI green on ${snap.pinnedOid.slice(0, 7)}, no conflict, no unresolved threads, has main's latest commit` };
}

// One check run from GitHub's check-runs API, as the bucket names gh pr checks uses.
export function bucketOf({ status, conclusion }) {
  if (status !== 'completed') return 'pending';
  if (conclusion === 'success' || conclusion === 'neutral') return 'pass';
  if (conclusion === 'skipped') return 'skipping';
  if (conclusion === 'cancelled') return 'cancel';
  return 'fail';
}

// After merge-pr's own update: the new head is pinned only if it is that update, a merge commit
// whose first parent is the commit pinned before. head: { oid, parents: [oid] }.
// Returns { pin: oid } | { stop: reason } | {} (GitHub has not moved the head yet: look again).
export function afterUpdate({ pinnedOid, head }) {
  if (head.oid === pinnedOid) return {};
  if (head.parents[0] === pinnedOid) return { pin: head.oid };
  return { stop: 'the branch got an untested commit that merge-pr did not make: run merge-pr again for its checks' };
}

// `gh pr merge` can fail after GitHub has merged (the connection drops before the answer comes
// back: #613). pr: { state, headRefOid } read again after the failure, or null if that read failed
// too. Merged at the commit CI passed -> it worked; anything else -> the merge really failed.
export function mergedDespiteError(pr, pinnedOid) {
  return !!pr && pr.state === 'MERGED' && pr.headRefOid === pinnedOid;
}

// Batches: each PR in the order given, one at a time, so each next PR is updated onto the main the
// previous merge made. mergeOne(pr) resolves { merged, reason }; a PR that cannot merge (or whose
// run throws) is skipped with its reason and the rest carry on. exitCode is 0 only if all merged.
export async function runBatch(prs, merge) {
  const results = [];
  for (const pr of [...new Set(prs)]) {
    let r;
    try { r = await merge(pr); } catch (e) { r = { merged: false, reason: `crashed: ${e.message}` }; }
    results.push({ pr, ...r });
  }
  return { results, exitCode: results.every((r) => r.merged) ? 0 : 1 };
}

const run = (cmd, argv) => spawnSync(cmd, argv, { encoding: 'utf8' });
const sh = (cmd, argv) => { const r = run(cmd, argv); return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() }; };
const gh = (...argv) => sh('gh', argv);
const git = (...argv) => sh('git', argv);
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
class Stop extends Error {}
const stop = (why) => { throw new Stop(why); };
const ghJson = (...argv) => { const r = gh(...argv); if (!r.ok) stop(`gh ${argv.slice(0, 2).join(' ')} failed: ${r.err.split('\n')[0]}`); return JSON.parse(r.out); };

// One PR: wait, update and merge as decide() says. Resolves { merged, reason, headRefName }.
async function mergeOne(PR, { DRY, owner, name }) {
  const say = (line) => console.log(`#${PR} ${line}`);
  try {
    // One look at everything decide() needs.
    const snapshot = (pinnedOid, waitedMs) => {
      const pr = ghJson('pr', 'view', PR, '--json', 'number,state,isDraft,headRefName,headRefOid,baseRefName,author,mergeable,mergeStateStatus');
      const snap = { pr, pinnedOid: pinnedOid || pr.headRefOid, waitedMs, mergeable: pr.mergeable, mergeStateStatus: pr.mergeStateStatus };
      if (pr.state !== 'OPEN') return snap;   // decide() stops before needing the rest (a merged branch may be gone)
      snap.behind = ghJson('api', `repos/${owner}/${name}/compare/main...${encodeURIComponent(pr.headRefName)}`).behind_by;
      // The pinned commit's own check runs (latest run per name), never whatever the PR shows now.
      snap.checks = ghJson('api', `repos/${owner}/${name}/commits/${snap.pinnedOid}/check-runs?per_page=100`)
        .check_runs.map((r) => ({ name: r.name, bucket: bucketOf(r) }));
      snap.unresolvedThreads = ghJson('api', 'graphql', '-f', `query={repository(owner:"${owner}",name:"${name}"){pullRequest(number:${PR}){reviewThreads(first:100){nodes{isResolved}}}}}`)
        .data.repository.pullRequest.reviewThreads.nodes.filter((t) => !t.isResolved).length;
      return snap;
    };

    let started = Date.now();
    let snap = snapshot(null, 0);
    let pinnedOid = snap.pinnedOid;
    let updates = 0;
    let d;
    let unknownSince = null;
    let draftSince = null;
    for (;;) {
      unknownSince = snap.mergeable === 'UNKNOWN' ? (unknownSince ?? Date.now()) : null;
      snap.mergeableWaitedMs = unknownSince ? Date.now() - unknownSince : 0;
      draftSince = snap.pr.isDraft ? (draftSince ?? Date.now()) : null;
      snap.draftWaitedMs = draftSince ? Date.now() - draftSince : 0;
      if (snap.pr.isDraft) {
        if (DRY) stop('it is a draft; a real run would wait for `gh pr ready`');
        // Review fixes land while it is a draft: pin whatever head it has once it is ready, and
        // give that commit's CI its full wait.
        pinnedOid = null;
        started = Date.now();
      }
      snap.updates = updates;
      d = decide(snap);
      if (d.action === 'update') {
        if (DRY) stop(`${d.reason.split(':')[0]}; a real run would update it and wait for CI`);
        say(`… ${d.reason}`);
        const u = gh('pr', 'update-branch', PR);
        if (!u.ok) stop(`gh pr update-branch failed: ${u.err.split('\n')[0]}`);
        updates++;
        // GitHub takes a moment to move the head; pin it only once it is our merge commit.
        for (let i = 0; ; i++) {
          const { headRefOid } = ghJson('pr', 'view', PR, '--json', 'headRefOid');
          const { parents } = ghJson('api', `repos/${owner}/${name}/commits/${headRefOid}`);
          const a = afterUpdate({ pinnedOid, head: { oid: headRefOid, parents: parents.map((p) => p.sha) } });
          if (a.stop) stop(a.stop);
          if (a.pin) { pinnedOid = a.pin; break; }
          if (i >= HEAD_MOVE_POLLS) stop('GitHub did not move the branch within a minute of updating it');
          await sleep(MERGEABLE_POLL_MS);
        }
        say(`… updated to ${pinnedOid.slice(0, 7)}; waiting for its CI`);
        started = Date.now();
        unknownSince = null;   // the new commit gets its own 30 s for mergeability
        snap = snapshot(pinnedOid, 0);
        continue;
      }
      if (d.action !== 'wait') break;
      say(`… ${d.reason}`);
      await sleep(d.ms);
      snap = snapshot(pinnedOid, Date.now() - started);
      pinnedOid = snap.pinnedOid;
    }
    if (d.action === 'stop') stop(d.reason);
    say(`✓ ${d.reason} (${snap.checks.map((c) => `${c.name}: ${c.bucket}`).join(', ')}; ${snap.mergeStateStatus})`);
    if (DRY) { say('Dry run: ready to merge. Nothing was changed.'); return { merged: true, reason: 'ready to merge', headRefName: snap.pr.headRefName }; }

    // --match-head-commit: GitHub refuses the merge if the branch moved past the commit CI passed.
    const merged = gh('pr', 'merge', PR, '--merge', '--match-head-commit', pinnedOid);
    if (!merged.ok) {
      // Ask again (a few tries, the network just failed once) whether GitHub merged it anyway.
      let after = null;
      for (let i = 0; i < 4 && !after; i++) {
        if (i) await sleep(5000);
        try { after = ghJson('pr', 'view', PR, '--json', 'state,headRefOid'); } catch { after = null; }
      }
      if (!mergedDespiteError(after, pinnedOid)) stop(`gh pr merge failed: ${merged.err}`);
      say(`✓ Merged (GitHub merged it; only its answer was lost: ${merged.err.split('\n')[0]})`);
    } else say('✓ Merged');
    return { merged: true, reason: `merged at ${pinnedOid.slice(0, 7)}`, headRefName: snap.pr.headRefName };
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
    console.error(`✗ Not merging #${PR}: ${e.message}`);
    return { merged: false, reason: e.message };
  }
}

// Bring the folder level with origin/main after merging (CLAUDE.md: report status, branch and
// remotes before pulling). mergedBranches: the branches just merged. Returns true when it worked.
function syncMain(mergedBranches) {
  console.log(`git status: ${git('status', '-sb').out.split('\n')[0]}`);
  console.log(`remote: ${git('remote', 'get-url', 'origin').out}`);
  const current = git('branch', '--show-current').out;
  // In a worktree, main is usually checked out in the project folder, and git will not move a
  // branch that is checked out elsewhere. Fast-forward that folder too, unless it has unsaved
  // changes (then say so and leave it).
  const mainAt = git('worktree', 'list', '--porcelain').out.split('\n\n')
    .find((w) => /^branch refs\/heads\/main$/m.test(w))?.split('\n')[0].replace(/^worktree /, '');
  const here = git('rev-parse', '--show-toplevel').out;
  if (current !== 'main' && mainAt && here && fs.existsSync(mainAt) && fs.realpathSync(mainAt) !== fs.realpathSync(here)) {
    const r = git('fetch', 'origin', 'main');
    if (!r.ok) { console.error(`✗ git fetch origin main failed: ${r.err}`); return false; }
    const origin = git('rev-parse', '--short', 'origin/main').out;
    if (git('-C', mainAt, 'status', '--porcelain').out) {
      console.log(`✓ origin/main at ${origin}. ${mainAt} has unsaved changes, so it was left as it is: run git pull --ff-only there`);
      return true;
    }
    const ff = git('-C', mainAt, 'merge', '--ff-only', '-q', 'origin/main');
    if (!ff.ok) { console.error(`✗ Could not fast-forward ${mainAt}: ${ff.err}`); return false; }
    console.log(`✓ ${mainAt} is on main = origin/main at ${origin}`);
    return true;
  }
  // Already working on another branch (no merged one is checked out): move main forward
  // without a checkout, so that branch and its unsaved edits stay as they are.
  if (current && current !== 'main' && !mergedBranches.includes(current)) {
    const r = git('fetch', 'origin', 'main:main');
    if (!r.ok) { console.error(`✗ git fetch origin main:main failed: ${r.err}`); return false; }
    const head = git('rev-parse', 'main').out;
    const ok = head === git('rev-parse', 'origin/main').out;
    console.log(ok ? `✓ main = origin/main at ${head.slice(0, 7)}; you stay on ${current}` : `✗ main is at ${head.slice(0, 7)}, not origin/main`);
    return ok;
  }
  if (git('status', '--porcelain').out) { console.error('✗ Working tree has changes, so main was not pulled. Merge is done.'); return false; }
  for (const step of [['switch', 'main'], ['pull', '--ff-only']]) {
    const r = git(...step);
    if (!r.ok) { console.error(`✗ git ${step.join(' ')} failed: ${r.err}`); return false; }
  }
  const head = git('rev-parse', 'HEAD').out;
  const origin = git('rev-parse', 'origin/main').out;
  const clean = !git('status', '--porcelain').out;
  console.log(head === origin && clean ? `✓ main = origin/main at ${head.slice(0, 7)}, tree clean` : `✗ main is at ${head.slice(0, 7)}, origin/main at ${origin.slice(0, 7)}, clean: ${clean}`);
  return head === origin && clean;
}

async function main() {
  const args = process.argv.slice(2);
  const DRY = args.includes('--dry-run');
  const prs = args.filter((a) => /^\d+$/.test(a));
  if (!prs.length) { console.error('Usage: npm run merge-pr -- <pr-number> [<pr-number> ...] [--dry-run]'); process.exit(2); }

  let repo;
  try { repo = ghJson('repo', 'view', '--json', 'nameWithOwner'); } catch (e) { console.error(`✗ ${e.message}`); process.exit(1); }
  const [owner, name] = repo.nameWithOwner.split('/');

  // A crash (not a broken rule) still shows its stack, then counts as a skip.
  const merge = (pr) => mergeOne(pr, { DRY, owner, name }).catch((e) => { console.error(`✗ #${pr} crashed:`, e); throw e; });
  const { results, exitCode } = await runBatch(prs, merge);
  if (prs.length > 1) {
    console.log(DRY ? '\nSummary (dry run, nothing merged):' : '\nSummary:');
    for (const r of results) console.log(`  ${r.merged ? (DRY ? '○ ready' : '✓ merged') : '✗ skipped'} #${r.pr}: ${r.reason}`);
  }
  const mergedBranches = results.filter((r) => r.merged).map((r) => r.headRefName);
  const synced = DRY || !mergedBranches.length || syncMain(mergedBranches);
  process.exit(exitCode || (synced ? 0 : 1));
}

// realpath: a symlinked folder must not turn `npm run merge-pr` into a silent no-op.
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) await main();
