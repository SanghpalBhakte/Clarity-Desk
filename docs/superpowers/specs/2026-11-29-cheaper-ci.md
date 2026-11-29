# Cheaper CI, same safety (2026-11-29)

Actions stopped on 2026-11-29 because GitHub flagged the account, which blocked every merge and ship. (It was first blamed on running out of minutes, but the repo is public, so Actions minutes are free.) This spec still cuts the time CI spends, so merges wait less, without lowering what it protects.

## Today

- `test.yml` (job `test`) runs the whole suite, about 10 to 20 minutes, **twice per change**: on the pull request and again on the push to `main` after the merge.
- The run on `main` is the only browser check of the combined `main`. `npm run ship` runs only `npm test` (no browser) before it deploys, then the live smoke test after.
- Most of this month's PRs changed only tooling (scripts, docs, unit tests, hooks), yet each paid for the full browser suites.
- A fixup push starts a new run while the old one keeps running.

## Changes

1. **One full run per change, checked before the merge instead of after.**
   - Remove `push: branches: [main]` from `test.yml`.
   - `npm run merge-pr` gets new rules:
     - The PR must target `main`.
     - The PR branch must include `main`'s latest commit, so its behind count is 0 (GitHub compare API).
     - The head commit must be the one CI passed on: it stops if the branch got a new commit during the wait, and it merges with `--match-head-commit <that commit>`, so GitHub refuses the merge if the branch moved after that.
   - When the branch is behind, it stops and says so. Updating the branch (`gh pr update-branch <n>`) starts a fresh CI run on the merged result. It does not update the branch itself, because right after an update the old commit's green checks can still show and be mistaken for the new commit's.
   - It checks twice: before waiting for CI (fail fast), and again right before merging (in case `main` moved during the wait).
   - Net safety: the commit that lands on `main` has the same files as the commit CI tested, and a problem now blocks the merge instead of being reported after it.
2. **Tooling-only PRs run the quick suite.**
   - `scripts/ci-scope.mjs` lists the PR's changed files and chooses `quick` or `full`. It runs `git diff --name-only --no-renames HEAD^1 HEAD` on the PR's merge commit. `--no-renames` lists both paths of a moved file, so moving a spec into `docs/` still counts as changing a spec.
   - **quick**: `npm ci`, `npm run lint`, `npm test`, about 2 minutes. Used only when **every** changed file matches the quick list.
   - **full**: everything that runs today.
   - The quick list: `docs/**`, any `*.md`, `scripts/**` except `scripts/ci-scope.mjs`, `.claude/**`, `tests/unit-tests.json`, and any `tests/verify_*.mjs` that `npm test` runs (listed in `tests/unit-tests.json`). The `npm test` condition matters because some `verify_*` files drive a browser instead: `verify_scan_photo_check.mjs` runs under `test:photo-check`, which is a full-only step.
   - Everything else is full: app files, specs, Playwright config, `tests/*.mjs` helpers the specs import (`messy-desk.mjs`, `serve.mjs`, …), `.github/**`, `package*.json`, `firebase.json`, and anything unknown.
   - It is also full for any event other than `pull_request`, an empty file list, or a failed git command. If the scope step itself crashes, the run goes red, so nothing can merge.
   - Why each quick entry is safe: no browser test, app file or published file reads it. Checked 2026-11-29: specs import only `tests/*.mjs` helpers; `.md` files are hosting-ignored in `firebase.json` and not in `sw.js`; nothing in the app or specs imports `scripts/`. `npm test` still runs on every quick PR and covers `scripts/` and `tests/verify_*`.
   - `scripts/ci-scope.mjs` is full on purpose, so a change to the rules is itself fully tested.
   - The job keeps the name `test`, so `merge-pr` and the Linux-screenshot workflow are unchanged.
3. **A newer push cancels the PR's older run** (`concurrency`, PR runs only). Manual and screenshot-workflow runs are never cancelled.

## Risks that remain (accepted, written down)

- **Ship's own commits** (version bump in `sw.js`, `index.html` and `404.html`; Dev Notes in `data.js`; the jsDelivr pin) no longer get a CI run on `main`. That run used to finish after the deploy, so it never blocked anything. Ship still runs `npm test` and its `data.js` load check before deploying, and the live smoke test from here and from GitHub after.
- **A few-second window**: `main` could move between `merge-pr`'s last behind check and the merge. Only `merge-pr` and `ship` change `main`, and they don't run at the same time. The real fix, branch protection that requires branches to be up to date, isn't available for private repos on GitHub Free.
- **A merge done on the GitHub web page** skips `merge-pr`'s rules. CLAUDE.md already routes every merge through `merge-pr`.
- `merge-pr` can't tell a quick pass from a full pass. That's by design: the scope rules decide which one a PR needs.

## Not changed

- `live-check.yml` (daily live smoke), `ai-models.yml`, `weekly-checks.yml`, `visual-snapshots.yml`.
- `ship`'s own checks.
- A Playwright browser cache was considered and dropped: `--with-deps` still runs apt, so it saves under a minute and adds a cache key that can go stale.

## Expected cost (estimate)

| Change type | Today | After |
|---|---|---|
| Tooling PR | about 25 to 30 min | about 2 min |
| App PR | about 25 to 30 min | about 12 to 15 min (plus one more run only if `main` moved first) |

## Checks

- `tests/verify_ci_scope.mjs` is part of `npm test`. It covers the quick list, the full cases, `scripts/ci-scope.mjs` itself, non-PR events, an empty file list and a failed git command.
- Moving a spec into `docs/` was tried in a scratch repo: full.
- The compare call was tried against GitHub: 0 behind for an up-to-date branch, 7 for an old one.
- The rest of `merge-pr` (head pinning, the base check) runs for real only once CI is back. The first merges after 1 Dec are its test.
- The workflow's first real run is the PR that adds it. Its own change touches `.github/**`, so that run is full.
