---
name: ship
description: Use when the user says "ship" (or asks what is waiting to ship): runs the batched release of everything merged on main since the last ship.
---

# Ship

Merged PRs wait on `main`; nothing goes live until this runs. One ship sends several PRs out as one version.

1. See what is waiting: `npm run ship:check`. "Recent" or "unshipped" changes (e.g. for a review) means everything since the last ship. If it says "No user-facing commits", report "nothing to ship" and stop.
   Ship runs from the main folder, not a `.claude/worktrees/` session: from a worktree, stop and ask the owner to run it there.
2. Remove stray untracked files first: the script runs `git add -A`.
3. Run `npm run ship > .ship-run.log 2>&1` with the sandbox off (it reaches jsDelivr, Firebase and GitHub; a sandboxed run pushes its commits, then fails the jsDelivr check with ENOTFOUND) in the background (Bash `run_in_background`), and wait for the exit notification; don't poll. It takes about 10 minutes. If step 1 listed files to commit, put the commit message after `--`, since a background run can't answer the message prompt. The script (`scripts/ship.mjs`):
   - bumps the cache version if app files changed;
   - runs `npm test`, commits, and adds Dev Notes;
   - pushes, then runs `firebase deploy --only hosting` (plus the AI proxy if `ai-proxy/` changed);
   - waits until both sites serve the new files, then starts `live-check.yml` on GitHub's servers (the whole smoke test, which decides) and runs the 4 boot checks against each site from here while it runs; the whole `npm run test:smoke` runs here only when GitHub's check gives no result.
   A smoke failure prints a red warning and exits 1. The deploy stays live and nothing is rolled back.
4. Read only what the report needs: `tail -n 30 .ship-run.log` (the steps and the verdict), and `grep -n "passed\|failed\|flaky\|===" .ship-smoke.log` (smoke counts per site). Open the full logs only to read a failure.
   (`*.log` files are gitignored, and Firebase never publishes dotfiles.)
5. Done when `main` matches `origin/main` (same `HEAD`) and `git status` is clean.

Dev Notes come from commit subjects. A change that arrives through a merged PR leaves ship nothing to commit, so the PR's commit subject becomes the Dev Note.

## Report

Report the shipped version, the smoke result (both sites, and GitHub's check), and anything the script does not do.
