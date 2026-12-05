#!/usr/bin/env node
// SessionStart hook: bring the project folder level with GitHub's main, so the owner never has
// to pull by hand. Only a fast-forward, only when the folder is on main with no unsaved changes;
// anything else is left as it is and said in one line. Never blocks the session (always exits 0).

import { spawnSync } from 'node:child_process';

const dir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const git = (...argv) => {
  const r = spawnSync('git', ['-C', dir, ...argv], { encoding: 'utf8', timeout: 15000 });
  return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
};

const branch = git('branch', '--show-current').out;
if (branch !== 'main') { console.log(`Folder sync: on ${branch || 'a detached HEAD'}, not main; left as it is.`); process.exit(0); }
if (git('status', '--porcelain').out) { console.log('Folder sync: main has unsaved changes; left as it is.'); process.exit(0); }
const fetched = git('fetch', '-q', 'origin', 'main');
if (!fetched.ok) { console.log(`Folder sync: could not reach GitHub (${fetched.err.split('\n')[0]}); left as it is.`); process.exit(0); }
const before = git('rev-parse', '--short', 'HEAD').out;
const ff = git('merge', '--ff-only', '-q', 'origin/main');
const after = git('rev-parse', '--short', 'HEAD').out;
if (!ff.ok) console.log(`Folder sync: main has commits GitHub does not; not fast-forwarded (${before}).`);
else if (before !== after) console.log(`Folder sync: main updated ${before} → ${after} from GitHub.`);
process.exit(0);
