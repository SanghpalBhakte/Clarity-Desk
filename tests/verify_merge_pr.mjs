// merge-pr decisions (scripts/merge-when-ready.mjs): given what GitHub says about a PR, does it
// wait, merge, or stop and say why? Fake snapshots only: nothing here calls gh or touches git.
import { decide } from '../scripts/merge-when-ready.mjs';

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
expect('GitHub still working out mergeability -> wait', with_({ mergeable: 'UNKNOWN', mergeStateStatus: 'UNKNOWN' }), 'wait');

// Timeouts.
expect('no checks after 3 minutes -> stop (Actions off?)', with_({ checks: [], waitedMs: 3 * 60 * 1000 + 1 }), 'stop', /no CI checks appeared/);
expect('still pending after 20 minutes -> stop', with_({ checks: [{ name: 'test', bucket: 'pending' }], waitedMs: 20 * 60 * 1000 + 1 }), 'stop', /still pending after 20 minutes/);

// Every broken rule stops with its reason, even when CI is green.
expect('red CI -> stop', with_({ checks: [{ name: 'test', bucket: 'fail' }] }), 'stop', /CI failed: test/);
expect('cancelled CI -> stop', with_({ checks: [{ name: 'test', bucket: 'cancel' }] }), 'stop', /CI failed/);
expect('green checks but no "test" check -> stop', with_({ checks: [{ name: 'lint', bucket: 'pass' }] }), 'stop', /"test" check did not pass/);
expect('conflict -> stop', with_({ mergeable: 'CONFLICTING', mergeStateStatus: 'DIRTY' }), 'stop', /mergeable is CONFLICTING/);
expect('draft -> stop', with_({ pr: { isDraft: true } }), 'stop', /draft/);
expect('unresolved review thread -> stop', with_({ unresolvedThreads: 2 }), 'stop', /2 review thread/);
expect('not a claude/* branch -> stop', with_({ pr: { headRefName: 'feature/x' } }), 'stop', /not a claude\/\* branch/);
expect('Dependabot author -> stop', with_({ pr: { author: { login: 'app/dependabot' } } }), 'stop', /Dependabot/);
expect('base is not main -> stop', with_({ pr: { baseRefName: 'dev' } }), 'stop', /targets dev/);
expect('already merged -> stop', with_({ pr: { state: 'MERGED' } }), 'stop', /it is MERGED/);
expect('behind main -> stop, with commands you can paste', with_({ behind: 3 }), 'stop', /3 commit\(s\) behind main\. Run: gh pr update-branch 448, then npm run merge-pr -- 448 again/);
expect('mergeability unknown for 30 s -> stop', with_({ mergeable: 'UNKNOWN', mergeStateStatus: 'UNKNOWN', mergeableWaitedMs: 30 * 1000 + 1 }), 'stop', /mergeable is UNKNOWN/);
expect('mergeability budget is its own, not the CI wait', with_({ mergeable: 'UNKNOWN', mergeStateStatus: 'UNKNOWN', waitedMs: 19 * 60 * 1000, mergeableWaitedMs: 0 }), 'wait');
expect('behind unknown -> stop', with_({ behind: undefined }), 'stop', /could not tell/);

// Green checks must belong to the commit merge-pr started with.
expect('head moved during the wait -> stop, never merge', with_({ pr: { headRefOid: 'bbb222' } }), 'stop', /new commit while CI ran/);
expect('rules are checked before waiting: red beats pending', with_({ checks: [{ name: 'test', bucket: 'pending' }, { name: 'lint', bucket: 'fail' }] }), 'stop', /CI failed: lint/);

if (fails) process.exit(1);
console.log('merge-pr decision checks passed.');
