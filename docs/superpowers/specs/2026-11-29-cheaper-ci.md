# Cheaper CI, same safety (2026-11-29)

GitHub Free's Actions minutes ran out on 2026-11-29 (they reset on 1 Dec), which blocked every merge and ship. This spec cuts the minutes that CI spends without lowering what it protects.

## Today

- `test.yml` (job `test`) runs the whole suite, about 10 to 20 minutes, **twice per change**: on the pull request and again on the push to `main` after the merge.
- The run on `main` is the only browser check of the combined `main`. `npm run ship` runs only `npm test` (no browser) before it deploys, then the live smoke test after.
- Most of this month's PRs changed only tooling (scripts, docs, unit tests, hooks), yet each paid for the full browser suites.
- A fixup push starts a new run while the old one keeps running.

## Changes

1. **One full run per change, checked before the merge instead of after.**
   - Remove `push: branches: [main]` from `test.yml`.
   - `npm run merge-pr` gets a new rule: the PR branch must include `main`'s latest commit, so its behind count is 0 (GitHub compare API).
   - When the branch is behind, it stops and says so. Updating the branch (`gh pr update-branch <n>`) starts a fresh CI run on the merged result. It does not update the branch itself, because right after an update the old commit's green checks can still show and be mistaken for the new commit's.
   - It checks twice: before waiting for CI (fail fast), and again right before merging (in case `main` moved during the wait).
   - Net safety: the commit that lands on `main` has the same files as the commit CI tested, and a problem now blocks the merge instead of being reported after it.
2. **Tooling-only PRs run the quick suite.**
   - `scripts/ci-scope.mjs` lists the PR's changed files (`git diff --name-only HEAD^1 HEAD` on the PR's merge commit) and chooses `quick` or `full`.
   - **quick**: `npm ci`, `npm run lint`, `npm test`, about 2 minutes. Used only when **every** changed file matches the quick list.
   - **full**: everything that runs today.
   - The quick list: `docs/**`, any `*.md`, `scripts/**` except `scripts/ci-scope.mjs`, `.claude/**`, `tests/verify_*.mjs`, `tests/unit-tests.json`.
   - Everything else is full: app files, specs, Playwright config, `tests/*.mjs` helpers the specs import (`messy-desk.mjs`, `serve.mjs`, …), `.github/**`, `package*.json`, `firebase.json`, and anything unknown.
   - It is also full for any event other than `pull_request`, an empty file list, or a failed git command.
   - Why each quick entry is safe: no browser test, app file or published file reads it. Checked 2026-11-29: specs import only `tests/*.mjs` helpers; `.md` files are hosting-ignored in `firebase.json` and not in `sw.js`; nothing in the app or specs imports `scripts/`. `npm test` still runs on every quick PR and covers `scripts/` and `tests/verify_*`.
   - `scripts/ci-scope.mjs` is full on purpose, so a change to the rules is itself fully tested.
   - The job keeps the name `test`, so `merge-pr` and the Linux-screenshot workflow are unchanged.
3. **A newer push cancels the PR's older run** (`concurrency`, PR runs only). Manual and screenshot-workflow runs are never cancelled.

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
- `merge-pr`'s behind rule can only be tried against GitHub, so the first merges after 1 Dec are its test.
- The workflow's first real run is the PR that adds it. Its own change touches `.github/**`, so that run is full.
