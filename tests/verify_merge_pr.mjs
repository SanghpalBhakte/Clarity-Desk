// merge-pr decisions (scripts/merge-when-ready.mjs): given what GitHub says about a PR, does it
// wait, merge, or stop and say why? Fake snapshots only: nothing here calls gh or touches git.
import { decide, afterUpdate, bucketOf, runBatch, mergedDespiteError } from '../scripts/merge-when-ready.mjs';

let fails = 0;
const check = (name, ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${msg}`}`); if (!ok) fails++; };

// A PR that is ready: every field as GitHub reports it for a mergeable claude/* PR.
const ready = () => ({
  pr: { number: 448, state: 'OPEN', isDraft: false, headRefName: 'claude/x', baseRefName: 'main', author: { login: 'SanghpalBhakte' }, headRefOid: 'aaa111' },
  pinnedOid: 'aaa111',
  behind: 0,
  checks: [{ name: 'test', bucket: 'pass' }],
  mergeable: 'MERGEABLE',
  mergeStateStatus: 'CLEAN',
  unresolvedThreads: 0,
  waitedMs: 0,
});
const with_ = (patch) => { const s = ready(); for (const [k, v] of Object.entries(patch)) s[k] = k === 'pr' ? { ...s.pr, ...v } : v; return s; };
const expect = (name, snap, action, reasonRe) => {
  const r = decide(snap);
  const ok = r.action === action && (!reasonRe || reasonRe.test(r.reason || ''));
  check(name, ok, `got ${r.action} (${r.reason || ''}), want ${action}${reasonRe ? ` matching ${reasonRe}` : ''}`);
};

expect('green, up to date, no conflict, no threads -> merge', ready(), 'merge');
expect('CI still running -> wait', with_({ checks: [{ name: 'test', bucket: 'pending' }] }), 'wait');
expect('no checks yet -> wait', with_({ checks: [] }), 'wait');
// Seen on #526 right after an update: GitGuardian had reported, Tests had not registered yet.
expect('other checks done, "test" not registered yet -> wait', with_({ checks: [{ name: 'GitGuardian Security Checks', bucket: 'pass' }] }), 'wait');
expect('"test" never registers within 3 minutes -> stop', with_({ checks: [{ name: 'GitGuardian Security Checks', bucket: 'pass' }], waitedMs: 3 * 60 * 1000 + 1 }), 'stop', /"test" check/);
expect('GitHub still working out mergeability -> wait', with_({ mergeable: 'UNKNOWN', mergeStateStatus: 'UNKNOWN' }), 'wait');

// Timeouts.
expect('no checks after 3 minutes -> stop (Actions off?)', with_({ checks: [], waitedMs: 3 * 60 * 1000 + 1 }), 'stop', /no CI checks appeared/);
expect('still pending after 20 minutes -> stop', with_({ checks: [{ name: 'test', bucket: 'pending' }], waitedMs: 20 * 60 * 1000 + 1 }), 'stop', /still pending after 20 minutes/);

// Every broken rule stops with its reason, even when CI is green.
expect('red CI -> stop', with_({ checks: [{ name: 'test', bucket: 'fail' }] }), 'stop', /CI failed: test/);
expect('cancelled CI -> stop', with_({ checks: [{ name: 'test', bucket: 'cancel' }] }), 'stop', /CI failed/);
expect('"test" skipped -> stop', with_({ checks: [{ name: 'test', bucket: 'skipping' }] }), 'stop', /"test" check did not pass/);
expect('conflict -> stop', with_({ mergeable: 'CONFLICTING', mergeStateStatus: 'DIRTY' }), 'stop', /mergeable is CONFLICTING/);
// Drafts: Claude's PRs stay drafts until their review fixes are pushed (#527 merged mid-review).
expect('draft -> wait for gh pr ready', with_({ pr: { isDraft: true } }), 'wait', /draft/);
expect('draft with a new head commit -> wait, not stop (review fixes land while it is a draft)', with_({ pr: { isDraft: true, headRefOid: 'bbb222' } }), 'wait', /draft/);
expect('still a draft after 30 minutes -> stop', with_({ pr: { isDraft: true }, draftWaitedMs: 30 * 60 * 1000 + 1 }), 'stop', /still a draft/);
expect('unresolved review thread -> stop', with_({ unresolvedThreads: 2 }), 'stop', /2 review thread/);
expect('unresolved thread while CI runs -> stop now, not after CI', with_({ unresolvedThreads: 1, checks: [{ name: 'test', bucket: 'pending' }] }), 'stop', /1 review thread/);
expect('unresolved thread and behind main -> stop, no update', with_({ unresolvedThreads: 1, behind: 2 }), 'stop', /1 review thread/);
expect('draft with an open thread -> wait (its fixes are still coming)', with_({ unresolvedThreads: 1, pr: { isDraft: true } }), 'wait', /draft/);
expect('not a claude/* branch -> stop', with_({ pr: { headRefName: 'feature/x' } }), 'stop', /not a claude\/\* branch/);
expect('Dependabot author -> stop', with_({ pr: { author: { login: 'app/dependabot' } } }), 'stop', /Dependabot/);
expect('base is not main -> stop', with_({ pr: { baseRefName: 'dev' } }), 'stop', /targets dev/);
expect('already merged -> stop', with_({ pr: { state: 'MERGED' } }), 'stop', /it is MERGED/);
// Behind main: merge-pr brings the branch up to date itself, a few times at most.
expect('behind main -> update the branch', with_({ behind: 3 }), 'update', /3 commit\(s\) behind main/);
expect('behind main while CI runs -> update (no point waiting for stale CI)', with_({ behind: 1, checks: [{ name: 'test', bucket: 'pending' }] }), 'update');
expect('behind main with red CI -> update (the red may be main\'s fault)', with_({ behind: 1, checks: [{ name: 'test', bucket: 'fail' }] }), 'update');
expect('still behind after 3 updates -> stop', with_({ behind: 1, updates: 3 }), 'stop', /3 times/);
expect('broken rule beats updating: Dependabot and behind -> stop', with_({ behind: 2, pr: { author: { login: 'app/dependabot' } } }), 'stop', /Dependabot/);
expect('a draft is never updated: draft and behind -> wait', with_({ behind: 2, pr: { isDraft: true } }), 'wait', /draft/);
expect('mergeability unknown for 30 s -> stop', with_({ mergeable: 'UNKNOWN', mergeStateStatus: 'UNKNOWN', mergeableWaitedMs: 30 * 1000 + 1 }), 'stop', /mergeable is UNKNOWN/);
expect('mergeability budget is its own, not the CI wait', with_({ mergeable: 'UNKNOWN', mergeStateStatus: 'UNKNOWN', waitedMs: 19 * 60 * 1000, mergeableWaitedMs: 0 }), 'wait');
expect('behind unknown -> stop', with_({ behind: undefined }), 'stop', /could not tell/);

// Green checks must belong to the commit merge-pr started with.
expect('head moved during the wait -> stop, never merge', with_({ pr: { headRefOid: 'bbb222' } }), 'stop', /new commit while CI ran/);
expect('rules are checked before waiting: red beats pending', with_({ checks: [{ name: 'test', bucket: 'pending' }, { name: 'lint', bucket: 'fail' }] }), 'stop', /CI failed: lint/);

// After its own update, merge-pr pins the new head only if that head is its update: a merge
// commit on top of the commit it had pinned. Anything else is someone else's untested push.
const pinOk = afterUpdate({ pinnedOid: 'aaa111', head: { oid: 'ccc333', parents: ['aaa111', 'mmm999'] } });
check('own update -> pin the new head', pinOk.pin === 'ccc333', JSON.stringify(pinOk));
const pinOther = afterUpdate({ pinnedOid: 'aaa111', head: { oid: 'ddd444', parents: ['ccc333'] } });
check('someone pushed on top -> stop', !pinOther.pin && /untested commit/.test(pinOther.stop || ''), JSON.stringify(pinOther));
const pinSame = afterUpdate({ pinnedOid: 'aaa111', head: { oid: 'aaa111', parents: ['zzz000'] } });
check('head did not move yet -> no pin, no stop (look again)', !pinSame.pin && !pinSame.stop, JSON.stringify(pinSame));

// Check runs are read for the pinned commit itself (GitHub's check-runs API), so a green run can
// only ever belong to the commit that gets merged. bucketOf maps one run to gh's buckets.
const buckets = [
  [{ status: 'queued', conclusion: null }, 'pending'],
  [{ status: 'in_progress', conclusion: null }, 'pending'],
  [{ status: 'completed', conclusion: 'success' }, 'pass'],
  [{ status: 'completed', conclusion: 'neutral' }, 'pass'],
  [{ status: 'completed', conclusion: 'skipped' }, 'skipping'],
  [{ status: 'completed', conclusion: 'cancelled' }, 'cancel'],
  [{ status: 'completed', conclusion: 'failure' }, 'fail'],
  [{ status: 'completed', conclusion: 'timed_out' }, 'fail'],
  [{ status: 'completed', conclusion: 'action_required' }, 'fail'],
  [{ status: 'completed', conclusion: 'stale' }, 'fail'],
];
for (const [run, want] of buckets) check(`check run ${run.status}/${run.conclusion} -> ${want}`, bucketOf(run) === want, `got ${bucketOf(run)}`);

// Batches: PRs go one after another in the order given; a PR that cannot merge is skipped with
// its reason and the rest carry on; exit 0 only when every PR merged.
const fakeMergeOne = (outcomes) => {
  const calls = [];
  const fn = async (pr) => { calls.push(pr); return outcomes[pr]; };
  return { fn, calls };
};
{
  const f = fakeMergeOne({
    515: { merged: true, reason: 'CI green on aaa1111' },
    516: { merged: false, reason: 'CI failed: test' },
    517: { merged: true, reason: 'CI green on bbb2222' },
  });
  const r = await runBatch(['515', '516', '517'], f.fn);
  check('batch runs in the order given', f.calls.join(',') === '515,516,517', f.calls.join(','));
  check('red PR in the middle does not stop the rest', r.results.map((x) => `${x.pr}:${x.merged}`).join(',') === '515:true,516:false,517:true', JSON.stringify(r.results));
  check('skipped PR keeps its reason', r.results[1].reason === 'CI failed: test', JSON.stringify(r.results[1]));
  check('anything skipped -> exit 1', r.exitCode === 1, `got ${r.exitCode}`);
}
{
  const f = fakeMergeOne({ 1: { merged: true, reason: 'ok' }, 2: { merged: true, reason: 'ok' } });
  const r = await runBatch(['1', '2'], f.fn);
  check('all merged -> exit 0', r.exitCode === 0, `got ${r.exitCode}`);
}
{
  const f = fakeMergeOne({ 7: { merged: true, reason: 'ok' } });
  const r = await runBatch(['7', '7'], f.fn);
  check('a PR named twice runs once', f.calls.join(',') === '7' && r.results.length === 1, f.calls.join(','));
}
{
  const r = await runBatch(['9'], async () => { throw new Error('gh exploded'); });
  check('a crash in one PR is a skip marked as a crash, not a crash of the batch', r.results[0].merged === false && /^crashed: gh exploded/.test(r.results[0].reason) && r.exitCode === 1, JSON.stringify(r));
}

// #613: gh pr merge lost its answer ("connection reset") after GitHub had merged.
check('merge call failed but the PR is merged at the tested commit -> merged', mergedDespiteError({ state: 'MERGED', headRefOid: 'aaa111' }, 'aaa111') === true, 'not merged');
check('merge call failed and the PR is still open -> failed', mergedDespiteError({ state: 'OPEN', headRefOid: 'aaa111' }, 'aaa111') === false, 'merged');
check('merged, but at a commit CI did not pass -> failed', mergedDespiteError({ state: 'MERGED', headRefOid: 'bbb222' }, 'aaa111') === false, 'merged');
check('could not read the PR again -> failed', mergedDespiteError(null, 'aaa111') === false, 'merged');

if (fails) process.exit(1);
console.log('merge-pr decision checks passed.');
