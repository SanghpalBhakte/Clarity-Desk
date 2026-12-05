#!/usr/bin/env node
// scripts/tidy.mjs -- remove merged worktrees and branches from the local folder, safely.
//
//   npm run tidy               fetch --prune, then remove what plan() says and print why
//   npm run tidy -- --dry-run  print the plan only (add --verbose to list every branch)
//
// Removes only worktrees whose claude/* branch is merged into origin/main and that have no
// unsaved changes, never the main folder or the one this command runs in, and deletes only
// merged claude/* branches (CLAUDE.md, Git safety). Uses `git worktree remove` without --force
// and `git branch -d` (never -D), so git itself refuses anything with unsaved or unmerged work.
// Stashes are never touched.
//
// "Merged" means the branch tip is reachable from origin/main but is not on main's own
// first-parent line: a PR branch merged in as a side branch. A branch freshly cut from main,
// with no commits of its own, is on that line, so another session's brand-new worktree is
// never taken for merged work. plan() is tested by tests/verify_tidy.mjs.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// tips: { branch: tip commit }. reachable: branches whose tip origin/main can reach.
// mainLine: origin/main's first-parent commits. Returns the branches that count as merged.
// reachableFromHead (optional): branches this folder's HEAD contains. git branch -d refuses the
// rest, so the plan leaves them for a run from an up-to-date main.
export function mergedBranches({ tips, reachable, mainLine, reachableFromHead }) {
  const line = new Set(mainLine);
  return reachable.filter((b) => b !== 'main' && !line.has(tips[b]) && (!reachableFromHead || reachableFromHead.includes(b)));
}

// Ignored files a command rebuilds. git worktree remove deletes ignored files without asking, so
// a worktree holding any other ignored file (.env.local, practice kits, Claude outputs/) is kept.
const REBUILDABLE = [/^node_modules\//, /^test-results\//, /^playwright-report\//, /^\.firebase\//, /^\.wrangler\//, /^\.tempmediaStorage\//, /(^|\/)\.DS_Store$/, /\.log$/];
const precious = (ignored = []) => ignored.filter((f) => !REBUILDABLE.some((re) => re.test(f)));

// here: this command's worktree. worktrees: [{ path, branch (null when detached), dirty, missing }].
// branches: local branch names. merged: the names that count as merged (see above).
// Returns { removeWorktrees: [{path, branch}], keepWorktrees: [{path, branch, why}],
//           deleteBranches: [name], prune: bool (git worktree prune for folders deleted by hand) }.
export function plan({ here, worktrees, branches, merged }) {
  const isMerged = (b) => merged.includes(b);
  const removeWorktrees = [];
  const keepWorktrees = [];
  for (const w of worktrees) {
    if (w.missing) continue;   // git worktree prune clears these
    const keep = (why) => keepWorktrees.push({ path: w.path, branch: w.branch, why });
    const kept = precious(w.ignored);
    if (w.isMain || w.branch === 'main') keep('main\'s folder');
    else if (w.path === here) keep('this session runs here');
    else if (!w.branch) keep('detached HEAD: cannot tell whose work it is');
    else if (!w.branch.startsWith('claude/')) keep(`${w.branch} is not a claude/* branch`);
    else if (!isMerged(w.branch)) keep(`${w.branch} is not merged`);
    else if (w.dirty) keep('unsaved changes');
    else if (kept.length) keep(`ignored files git would delete: ${kept.slice(0, 3).join(', ')}${kept.length > 3 ? ` and ${kept.length - 3} more` : ''}`);
    else removeWorktrees.push({ path: w.path, branch: w.branch });
  }
  const stillOut = new Set(keepWorktrees.map((w) => w.branch).filter(Boolean));
  const deleteBranches = branches.filter((b) => b.startsWith('claude/') && isMerged(b) && !stillOut.has(b));
  return { removeWorktrees, keepWorktrees, deleteBranches, prune: worktrees.some((w) => w.missing) };
}

function main() {
  const DRY = process.argv.includes('--dry-run');
  const git = (...argv) => { const r = spawnSync('git', argv, { encoding: 'utf8' }); return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() }; };
  const lines = (s) => s.split('\n').filter(Boolean);

  const f = git('fetch', '--prune', 'origin');
  if (!f.ok) { console.error(`✗ git fetch --prune origin failed: ${f.err.split('\n')[0]}`); process.exit(1); }

  const here = git('rev-parse', '--show-toplevel').out;
  // git lists the main worktree first.
  const worktrees = git('worktree', 'list', '--porcelain').out.split('\n\n').filter(Boolean).map((block, i) => {
    const path = /^worktree (.*)$/m.exec(block)[1];
    const branch = /^branch refs\/heads\/(.*)$/m.exec(block)?.[1] || null;
    const missing = /^prunable/m.test(block) || !fs.existsSync(path);
    // Can't read its status: count it as dirty, so it is kept.
    const st = missing ? { ok: true, out: '' } : git('-C', path, 'status', '--porcelain', '--ignored');
    const entries = lines(st.out);
    return {
      path, branch, missing, isMain: i === 0,
      dirty: !st.ok || entries.some((l) => !l.startsWith('!! ')),
      ignored: entries.filter((l) => l.startsWith('!! ')).map((l) => l.slice(3).replace(/^"|"$/g, '')),
    };
  });
  const tips = Object.fromEntries(lines(git('for-each-ref', 'refs/heads', '--format=%(refname:short) %(objectname)').out).map((l) => l.split(' ')));
  const branches = Object.keys(tips);
  const merged = mergedBranches({
    tips,
    reachable: lines(git('branch', '--merged', 'origin/main', '--format=%(refname:short)').out),
    reachableFromHead: lines(git('branch', '--merged', 'HEAD', '--format=%(refname:short)').out),
    mainLine: lines(git('rev-list', '--first-parent', 'origin/main').out),
  });

  const p = plan({ here, worktrees, branches, merged });
  for (const w of p.keepWorktrees) console.log(`  keep    ${w.path} (${w.why})`);
  for (const w of p.removeWorktrees) console.log(`  remove  ${w.path} (${w.branch}, merged)`);
  if (p.prune) console.log('  prune   worktree records whose folder is gone');
  const shown = process.argv.includes('--verbose') ? p.deleteBranches : p.deleteBranches.slice(0, 10);
  const more = p.deleteBranches.length - shown.length;
  console.log(`  delete  ${p.deleteBranches.length} merged claude/* branch(es)${shown.length ? `: ${shown.join(', ')}` : ''}${more ? `, and ${more} more (--verbose lists them)` : ''}`);
  const stashes = lines(git('stash', 'list').out).length;
  if (stashes) console.log(`  keep    ${stashes} stash(es) (never touched)`);
  if (DRY) { console.log('Dry run: nothing was changed.'); return; }

  let failed = 0;
  if (p.prune) { const r = git('worktree', 'prune'); if (!r.ok) { failed++; console.error(`✗ git worktree prune: ${r.err}`); } }
  for (const w of p.removeWorktrees) {
    const r = git('worktree', 'remove', w.path);
    if (!r.ok) { failed++; console.error(`✗ kept ${w.path}: ${r.err.split('\n')[0]}`); }
  }
  // A branch whose worktree could not be removed is still checked out, and -d refuses it.
  for (const b of p.deleteBranches) {
    const r = git('branch', '-d', b);
    if (!r.ok) { failed++; console.error(`✗ kept branch ${b}: ${r.err.split('\n')[0]}`); }
  }
  console.log(failed ? `Done, ${failed} item(s) kept (see above).` : `✓ Removed ${p.removeWorktrees.length} worktree(s) and ${p.deleteBranches.length} branch(es).`);
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) main();
