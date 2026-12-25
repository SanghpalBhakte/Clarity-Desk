# Clarity Desk — Agent Instructions

Offline-first academic PWA (timetable, attendance, tasks, vault, notices, "Ask Desk" assistant).
Vanilla JS, no build step. `localStorage` is the source of truth; Firebase is optional and must stay optional.

## Key files
- `index.html` — app shell, head theme bootstrap, modal templates, nav
- `app.js` — core logic (monolithic, no module boundaries — high risk)
- `style.css` — themes, layout, responsive system
- `data.js` — fallback/default datasets
- `manifest.json`, `sw.js` — PWA manifest and service worker/cache versioning
- `firebase-config.js` — optional cloud config
- `PROJECT_MEMORY.md` — history and past bug-fix intent only; current storage keys are in `docs/ARCHITECTURE.md` and `tests/storage-keys.json`
- `tests/` — regression, normalization, PWA smoke, visual, release gate

## Working rules
- Plan first and wait for explicit approval before: a new feature, a change to a protected system or stored data, or a change to how a screen looks or works for students. Bug fixes, tests, tooling and docs can go ahead, since nothing reaches `main` except through a reviewed PR.
- For look/feel or will-it-work questions, a quick browser check beats a long plan (it changes nothing).
- Make the smallest safe change. No unrelated cleanup, refactors, or redesigns.
- Don't invent new architecture unless clearly necessary.
- Be concise. Explain only when asked, apart from the one `Why:` line for non-obvious decisions.
- Read only the files you need. Grep/glob before opening directories (`app.js` is huge; read line ranges).
- Reuse existing components, helpers, styles and patterns. Never create parallel versions of existing things.
- Edits: show only changed files as diffs. Never rewrite untouched files.
- No new dependencies unless unavoidable; justify in one line.
- Free tiers only. Nothing needing a paid plan (including Firebase Blaze).
- Ask one question before coding if something is ambiguous.
- If you change structure or data flow, update `docs/ARCHITECTURE.md` in the same task.
- Read `docs/ARCHITECTURE.md` for structure and data flow instead of exploring from scratch; `docs/AUDIT.md` lists known issues.
- Screens students see follow `docs/POLISH.md`: anything new on Today replaces or folds something, or changes the spec first.
- `app.js` and `style.css` have a line ceiling (`tests/size-ceiling.json`). New features go in their own lazy file. Raising it needs a written reason.

## Daily loop
- Start with `git status -sb`, the intended outcome and one way to prove it. Check existing tests and prior decisions. Carry approvals forward within scope. Ask again only if a new decision is needed.
- Keep one writer per change. When switching agents, pass the branch/worktree, current diff, decisions, exact checks and results, and the next open question. Verify what changed since the handoff before repeating work.
- While iterating, reproduce the issue first. Run the closest check after each small fix, e.g. `node tests/verify_ci_scope.mjs` for CI scope or `npx playwright test tests/toasts.spec.ts --project=chromium-mobile -g "celebrations during class"` for that phone flow. Confirm the intended case ran. If the same failure repeats, isolate the cause before trying another fix.
- Before review, inspect the whole diff (including new files) against `CODING_STANDARDS.md`, check the most likely adjacent regression and run **all** applicable Verification commands below on the final changes. After fixes, rerun affected checks. Reuse results only while their inputs and environment are unchanged. Report skips and unverified cases. Run touched specs with `--project=chromium-desktop` as well as phone size: CI's `test:sync-flows` and `test:screens` run only at laptop size.
- Follow the draft, review and latest-commit CI rules below. `merge-pr` only accepts `claude/*`. For other branches, report the PR state and any pending merge step. Keep shipping separate.

## Protected systems — inspect carefully, explain risk before touching
- `cos_*` storage schemas
- attendance calculations and history
- timetable parsing
- General + user-group filtering
- backup / restore
- OCR flows
- offline-first behavior
- service worker / manifest / cache update behavior
- subject normalization compatibility
- existing navigation behavior
- current 12-hour AM/PM formatting

## Data safety
- Never rename storage keys or change stored shapes without a migration path.
- No silent destructive writes: parser/OCR/AI/cleanup output must go through a review/preview flow before persisting.
- Backup/restore must stay compatible.

## Verification (run, don't assume)
- Before pushing → `npm run test:changed`: runs the CI suites the changed files need. On a red CI run, `npm run test:ci-log -- <run-id>` prints only the failures.
- Logic changes → `npm run lint && npm test`
- PWA/service worker/manifest/offline changes → `npm run test:pwa-smoke`
- UI/theme/layout/modal changes → `npm run test:visual` (on a Mac this runs the layout checks only; screenshots are compared on Linux in CI)
- Release readiness → `npm run release:check`
- Looking at a screen (boards, before/after) → `npm run ui:shots -- --screen <s> --desk messy --scale 1 [--crop <sel>]`: the real app at phone and laptop size, cached. Linux screenshots for CI → `gh workflow run visual-snapshots.yml --ref <branch>` (commits them and reruns Tests); for a PR that changes how the app looks, run it right after opening the PR, before `merge-pr`, so the first Tests run is not spent on stale screenshots.
- Local preview: use `node tests/serve.mjs` (http://127.0.0.1:4173). `index.html` loads the app files from jsDelivr at a pinned commit (`app.js` and `style.css` as its smaller `.min` copies), so a plain static server shows the live code, not local edits; `tests/serve.mjs` rewrites those links to the local files. In a `.claude/worktrees/<name>` folder the server, Playwright and the board/cache/screenshot tools use that folder's own port (4200-4999, from the name; `tests/helpers/port.cjs`; `serve.mjs` prints it), so sessions running side by side never share a test server.
- Report exact failures; distinguish real regression vs setup issue vs pre-existing problem. Never weaken a test to pass.

## Git safety
- No `git reset --hard`, `git clean -fd` or force push. Merged `claude/*` branches may be deleted (GitHub auto-delete, `npm run tidy`, which also removes their worktrees); never an unmerged branch or anyone else's.
- Claude may commit and push to its own `claude/*` branch and open a PR without asking. Never push to `main` directly; `main` only changes through a merged PR or `npm run ship`.
- Claude may merge its own `claude/*` PR into `main` without asking, only when CI (`Tests`) is green on the latest commit, the branch has `main`'s latest commit (Tests runs on PRs only), there is no merge conflict, and no review thread is unresolved. Never merge Dependabot or anyone else's PR.
- Before pull/merge/rebase, report `git status`, branch, and remotes first.

## Shipping (batched: only when the user says "ship")
- Push a branch once per round: before each push run lint, `npm test` and the specs for the area touched; gather review/codex fixes into one push. Each push cancels and restarts CI and can leave the next run queued for many minutes.
- Open PRs with `gh pr create --draft`; run `gh pr ready <n>` only once the review is done and its fixes are pushed. merge-pr waits while a PR is a draft.
- Run `codex review --base origin/main` before `gh pr ready` only when the owner asks or the work is major, and fix or answer what it finds. Codex's GitHub app reviews again once the PR is ready (it skips drafts); merge-pr waits on its unresolved threads. If `codex review` was called for but cannot run, use the `code-review` skill on the branch instead and say so in the PR.
- After every change, merge the `claude/*` PR with `npm run merge-pr -- <n> [<n> ...]` (rules and behaviour in its header), and confirm the folder matches `origin/main` (same `HEAD`, clean `git status`). Do not run `npm run ship` then: merged PRs wait on `main` (nothing goes live until ship).
- Run `npm run ship` only when the user says to ship, so several PRs go out as one version: follow the `ship` skill. Exception: an urgent fix for something broken for students ships right away.
- Commit messages and PR commit subjects: plain words for students, because they become Dev Notes. Start with `chore:` for tooling/test-only changes. Never add a version label like `(vN)`: Dev Notes show the date, and the cache number stays internal.
- Git commands run from the Cowork VM on this folder (e.g. `git status`) can leave a `.git/index.lock` the VM cannot delete, which blocks the user's commit. If one appears, move it aside (`mv .git/index.lock .git/index.lock.stale`).

## Reporting format
After any change, report: files changed, what changed in each, commands run, actual results, remaining risks. Never say "done" without evidence.

## Agent skills

### Issue tracker

GitHub Issues on SanghpalBhakte/Clarity-Desk (via `gh`). See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: root `GLOSSARY.md` and `docs/adr/`. See `docs/agents/domain.md`.

### Product & UX research

Reddit + GitHub research workflow grounded in current code. See `docs/agents/research.md`.
