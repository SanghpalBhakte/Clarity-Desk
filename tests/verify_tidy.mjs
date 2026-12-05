// npm run tidy (scripts/tidy.mjs, #521): what it removes from the local folder and what it keeps.
// Fake git facts only: nothing here runs git or deletes anything.
import { plan, mergedBranches } from '../scripts/tidy.mjs';

let fails = 0;
const check = (name, ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${msg}`}`); if (!ok) fails++; };

const MAIN = '/p/Clarity Desk';
const wt = (path, branch, extra = {}) => ({ path, branch, dirty: false, ...extra });
// merged: claude/* branches whose work reached origin/main (merged in as a side branch).
const facts = (over = {}) => ({
  here: `${MAIN}/.claude/worktrees/now`,
  worktrees: [
    wt(MAIN, 'main'),
    wt(`${MAIN}/.claude/worktrees/now`, 'claude/now'),                // this session, merged
    wt(`${MAIN}/.claude/worktrees/done`, 'claude/done'),              // merged, clean
    wt(`${MAIN}/.claude/worktrees/edits`, 'claude/edits', { dirty: true }),   // merged, unsaved changes
    wt(`${MAIN}/.claude/worktrees/wip`, 'claude/wip'),                // not merged
    wt('/p/cd-timetable-clear', 'claude/outside'),                     // merged, outside the folder
    wt(`${MAIN}/.claude/worktrees/detached`, null),                    // detached HEAD
    wt(`${MAIN}/.claude/worktrees/gone`, 'claude/gone', { missing: true }),   // folder deleted by hand
  ],
  branches: ['main', 'claude/now', 'claude/done', 'claude/edits', 'claude/wip', 'claude/outside', 'claude/gone',
    'claude/old-merged', 'claude/old-open', 'today-up-next'],
  merged: ['claude/now', 'claude/done', 'claude/edits', 'claude/outside', 'claude/gone', 'claude/old-merged', 'today-up-next'],
  ...over,
});
const p = plan(facts());
const removed = (path) => p.removeWorktrees.some((w) => w.path === path);
const kept = (path) => p.keepWorktrees.find((w) => w.path === path);
const deleted = (b) => p.deleteBranches.includes(b);

// Worktrees.
check('merged and clean worktree -> removed', removed(`${MAIN}/.claude/worktrees/done`), JSON.stringify(p.removeWorktrees));
check('merged worktree outside the project folder -> removed', removed('/p/cd-timetable-clear'), JSON.stringify(p.removeWorktrees));
check('unsaved changes -> kept, says why', /unsaved/.test(kept(`${MAIN}/.claude/worktrees/edits`)?.why || ''), JSON.stringify(kept(`${MAIN}/.claude/worktrees/edits`)));
check('this session\'s worktree -> kept even though merged', /this session/.test(kept(`${MAIN}/.claude/worktrees/now`)?.why || ''), JSON.stringify(kept(`${MAIN}/.claude/worktrees/now`)));
check('not merged -> kept', /not merged/.test(kept(`${MAIN}/.claude/worktrees/wip`)?.why || ''), JSON.stringify(kept(`${MAIN}/.claude/worktrees/wip`)));
check('main\'s folder -> kept', !!kept(MAIN), JSON.stringify(p.keepWorktrees.map((w) => w.path)));
check('detached HEAD -> kept (cannot tell whose work it is)', !!kept(`${MAIN}/.claude/worktrees/detached`), 'removed');
check('a worktree whose folder is gone is left to git worktree prune, not removed', !removed(`${MAIN}/.claude/worktrees/gone`) && p.prune === true, JSON.stringify(p));

// Branches: only merged claude/* ones, never one a kept worktree still has checked out.
check('merged claude/* branch with no worktree -> deleted', deleted('claude/old-merged'), JSON.stringify(p.deleteBranches));
check('branch of a removed worktree -> deleted', deleted('claude/done') && deleted('claude/outside'), JSON.stringify(p.deleteBranches));
check('branch of a worktree whose folder is gone -> deleted after prune', deleted('claude/gone'), JSON.stringify(p.deleteBranches));
check('unmerged branch -> kept', !deleted('claude/old-open') && !deleted('claude/wip'), JSON.stringify(p.deleteBranches));
check('main -> never deleted', !deleted('main'), JSON.stringify(p.deleteBranches));
check('merged but not claude/* -> kept (someone else\'s)', !deleted('today-up-next'), JSON.stringify(p.deleteBranches));
check('branch still checked out in a kept worktree -> kept', !deleted('claude/edits') && !deleted('claude/now'), JSON.stringify(p.deleteBranches));

// Every worktree is accounted for exactly once.
const all = facts().worktrees.filter((w) => !w.missing).map((w) => w.path).sort();
const seen = [...p.removeWorktrees, ...p.keepWorktrees].map((w) => w.path).sort();
check('every worktree is either removed or kept, with a reason', JSON.stringify(all) === JSON.stringify(seen) && p.keepWorktrees.every((w) => w.why), JSON.stringify(seen));

// Nothing merged: nothing to do.
const none = plan(facts({ merged: [] }));
check('nothing merged -> nothing removed or deleted', !none.removeWorktrees.length && !none.deleteBranches.length, JSON.stringify(none));

// Review fixes for #530.
{
  // git worktree remove deletes ignored files silently: keep a worktree holding any that are not
  // rebuilt by a command (node_modules, test output).
  const q = plan(facts({ worktrees: [
    wt(MAIN, 'main'),
    wt(`${MAIN}/.claude/worktrees/now`, 'claude/now'),
    wt(`${MAIN}/.claude/worktrees/env`, 'claude/done', { ignored: ['node_modules/', '.env.local', 'test-results/'] }),
    wt(`${MAIN}/.claude/worktrees/deps`, 'claude/outside', { ignored: ['node_modules/', 'test-results/', 'playwright-report/', '.DS_Store', 'shots/.DS_Store', 'npm-debug.log'] }),
  ] }));
  const env = q.keepWorktrees.find((w) => w.path === `${MAIN}/.claude/worktrees/env`);
  check('ignored files git would delete (.env.local) -> kept, names them', /ignored/.test(env?.why || '') && /\.env\.local/.test(env?.why || ''), JSON.stringify(env));
  check('only rebuildable ignored files (node_modules, test output) -> still removed', q.removeWorktrees.some((w) => w.path === `${MAIN}/.claude/worktrees/deps`), JSON.stringify(q));
  check('branch of a worktree kept for ignored files -> kept', !q.deleteBranches.includes('claude/done'), JSON.stringify(q.deleteBranches));

  // The main folder is protected by being the main worktree, whatever branch it is on.
  const r = plan(facts({ worktrees: [wt(MAIN, 'claude/done', { isMain: true }), wt(`${MAIN}/.claude/worktrees/now`, 'claude/now')] }));
  check('main folder on a merged claude/* branch -> kept', !!r.keepWorktrees.find((w) => w.path === MAIN) && !r.removeWorktrees.length, JSON.stringify(r));
}

// What counts as merged: reachable from origin/main, but not on main's own first-parent line.
const m = mergedBranches({
  tips: { 'claude/pr-done': 'side1', 'claude/fresh': 'main3', 'claude/fresh-old': 'main1', 'claude/open': 'own9', main: 'main3' },
  reachable: ['claude/pr-done', 'claude/fresh', 'claude/fresh-old', 'main'],
  mainLine: ['main3', 'main2', 'main1'],
});
check('a PR branch merged in as a side branch counts as merged', m.includes('claude/pr-done'), JSON.stringify(m));
check('a branch fresh from main (no commits of its own) is not merged', !m.includes('claude/fresh') && !m.includes('claude/fresh-old'), JSON.stringify(m));
check('a branch main cannot reach is not merged', !m.includes('claude/open'), JSON.stringify(m));
check('main itself is not "merged"', !m.includes('main'), JSON.stringify(m));
// git branch -d refuses a branch this folder's HEAD does not contain: the plan must not promise it.
const mh = mergedBranches({
  tips: { 'claude/a': 'side1', 'claude/b': 'side2' },
  reachable: ['claude/a', 'claude/b'],
  reachableFromHead: ['claude/a'],
  mainLine: ['main3'],
});
check('merged into origin/main but not into this folder\'s HEAD -> left for later', mh.includes('claude/a') && !mh.includes('claude/b'), JSON.stringify(mh));

if (fails) process.exit(1);
console.log('tidy plan checks passed.');
