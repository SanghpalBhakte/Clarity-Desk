// Bash guard hook (.claude/hooks/bash-guard.mjs, retro 2026-11-29): the sandbox exclusions for
// gh / npx playwright / npm run test* only match a command that starts with the tool and has no
// pipe. A pipe crashed Chromium; `cat … && gh …` failed TLS. This feeds the hook sample commands
// and checks which ones it blocks (exit 2) and which it lets through (exit 0).
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const HOOK = path.join(ROOT, '.claude/hooks/bash-guard.mjs');
const run = (command) => spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ cwd: ROOT, tool_input: { command } }), encoding: 'utf8' });

let fails = 0;
const check = (name, ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${msg}`}`); if (!ok) fails++; };

const blocked = [
  'gh pr view 1 | head',
  'npx playwright test tests/x.spec.ts --reporter=line 2>&1 | tail -3',
  'npm run test:visual | tail -4',
  'cat > "$TMPDIR/b.md" <<EOF\nhi\nEOF\ngh issue create --body-file "$TMPDIR/b.md"',
  'git push && gh pr create --title t --body-file .pr/pr-body.md',
  'echo hi; npx playwright test',
  'gh pr create --title t --body "line one\nline two"',
  `cd "${ROOT}" && gh pr view 1`,
  'gh run view 1 --log-failed > "$TMPDIR/ci.log"',
  'npm run test:visual >> out.log 2>&1',
  'npm run ui:shots -- --screen today | tail -4',
  'npm --prefix ".claude/worktrees/x" run test:pwa-smoke',
  'npm -C .claude/worktrees/x run test',
];
const allowed = [
  'gh pr view 1',
  'gh pr create --title "a | b" --body-file .pr/pr-body.md',
  'npx playwright test tests/x.spec.ts --reporter=line',
  'npm run test:pwa-smoke',
  'npm run ui:shots -- --screen today --desk messy --scale 1',
  'gh pr create --title "a > b" --body-file .pr/pr-body.md',
  'npm run test:visual 2>&1',
  'npm run test:pwa-smoke --prefix .claude/worktrees/x',
  'npm --prefix .claude/worktrees/x run lint',
  'git log --oneline | head -3',
  'npm test 2>&1 | tail -1',
  'grep -n "gh pr" docs/x.md | head',
];
for (const c of blocked) { const r = run(c); check(`blocks: ${c.split('\n')[0]}`, r.status === 2, `exit ${r.status}`); }
for (const c of allowed) { const r = run(c); check(`allows: ${c}`, r.status === 0, `exit ${r.status}: ${r.stderr.trim()}`); }

const msg = run('gh pr view 1 | head').stderr;
check('message points at a body file both sides can read', msg.includes('.pr/pr-body.md') && !msg.includes('test-results/') && !msg.includes('$TMPDIR'), msg.trim());

if (fails) process.exit(1);
console.log('Bash guard checks passed.');
